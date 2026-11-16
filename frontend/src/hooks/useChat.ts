import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatRequest, ChatService } from '../types/api';
import type { Language, Messages } from '../i18n';
import type { Conversation, Message, UserProfile } from '../types/chat';
import type { ConversationAction } from './useConversations';
import { buildHistory } from '../services/chat/history';
import { blocksToMarkdown } from '../services/chat/blocks';
import { isAbortError, toUserMessage } from '../services/chat/errors';
import { detectUrgency, type UrgencyResult } from '../services/safety/urgencyDetection';
import { newConversation } from '../services/storage/conversationStorage';
import { createId } from '../utils/id';
import { makeConversationTitle } from '../utils/text';

export const MAX_MESSAGE_LENGTH = 2000;
const DEFAULT_REVEAL_DELAY = 320;

export interface Generation {
  conversationId: string;
  messageId: string;
}

export interface UseChatOptions {
  service: ChatService;
  profile: UserProfile;
  /** Idioma atual: vai em cada pedido (inclusive em "Tentar novamente"). */
  language: Language;
  /** Textos dos anúncios e erros, no idioma atual. */
  messages: Messages;
  conversations: Conversation[];
  activeConversationId: string | null;
  dispatch: (action: ConversationAction) => void;
  announce: (message: string, politeness?: 'polite' | 'assertive') => void;
  onUrgency?: (result: UrgencyResult) => void;
  revealDelayMs?: number;
}

export interface ChatApi {
  generation: Generation | null;
  send: (text: string) => Promise<boolean>;
  stop: () => void;
  retry: (conversationId: string, assistantMessageId: string) => Promise<void>;
  /** Cancela a geração se ela pertencer à conversa indicada (ou a qualquer uma, sem argumento). */
  cancelFor: (conversationId?: string) => void;
}

const nowIso = () => new Date().toISOString();

/** O perfil é fixado na primeira resposta: a conversa inteira usa o mesmo perfil. */
function conversationProfile(conversation: Conversation | undefined, fallback: UserProfile) {
  return (
    conversation?.messages.find((m) => m.role === 'assistant' && m.profile)?.profile ?? fallback
  );
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const id = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(id);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true },
    );
  });
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function useChat(options: UseChatOptions): ChatApi {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const [generation, setGeneration] = useState<Generation | null>(null);
  const current = useRef<(Generation & { controller: AbortController }) | null>(null);

  useEffect(() => () => current.current?.controller.abort(), []);

  const finish = useCallback((controller: AbortController) => {
    if (current.current?.controller === controller) {
      current.current = null;
      setGeneration(null);
    }
  }, []);

  const run = useCallback(
    async (conversationId: string, messageId: string, request: ChatRequest) => {
      const { service, dispatch, announce, revealDelayMs, messages: t } = latest.current;
      const controller = new AbortController();
      current.current = { conversationId, messageId, controller };
      setGeneration({ conversationId, messageId });
      announce(t.status.generating);
      const update = (fn: (m: Message) => Message, touch = false) =>
        dispatch({
          type: 'updateMessage',
          conversationId,
          messageId,
          update: fn,
          touchAt: touch ? nowIso() : undefined,
        });

      try {
        const response = await service.sendMessage(request, { signal: controller.signal });
        const blocks = response.blocks ?? [];
        const delay = revealDelayMs ?? (prefersReducedMotion() ? 0 : DEFAULT_REVEAL_DELAY);
        if (blocks.length > 1 && delay > 0) {
          for (let i = 1; i < blocks.length; i++) {
            update((m) => ({ ...m, status: 'streaming', blocks: blocks.slice(0, i) }));
            await sleep(delay, controller.signal);
          }
        }
        update(
          (m) => ({
            ...m,
            status: 'complete',
            content: response.content,
            blocks: blocks.length ? blocks : undefined,
            citations: response.citations,
            safetyLevel: response.safetyLevel,
            reviewedAt: response.reviewedAt,
            debug: response.debug,
            errorMessage: undefined,
          }),
          true,
        );
        announce(response.safetyLevel === 'urgent' ? t.status.readyUrgent : t.status.ready);
      } catch (error) {
        if (controller.signal.aborted || isAbortError(error)) return;
        update((m) => ({ ...m, status: 'error', errorMessage: toUserMessage(error, t) }), true);
        announce(t.status.failed, 'assertive');
      } finally {
        finish(controller);
      }
    },
    [finish],
  );

  const send = useCallback(
    async (raw: string): Promise<boolean> => {
      const text = raw.trim();
      const { conversations, activeConversationId, dispatch, announce, onUrgency } = latest.current;
      if (!text || text.length > MAX_MESSAGE_LENGTH || current.current) return false;

      const at = nowIso();
      let conversation = conversations.find((c) => c.id === activeConversationId);
      const profile = conversationProfile(conversation, latest.current.profile);
      if (!conversation) {
        conversation = newConversation(makeConversationTitle(text), at);
        dispatch({ type: 'create', conversation });
      }
      const urgency = detectUrgency(text);
      const userMessage: Message = {
        id: createId('msg'),
        role: 'user',
        content: text,
        createdAt: at,
        ...(urgency.urgent ? { safetyLevel: 'urgent' as const } : {}),
      };
      const assistantMessage: Message = {
        id: createId('msg'),
        role: 'assistant',
        content: '',
        profile,
        createdAt: at,
        status: 'pending',
      };
      const history = buildHistory(conversation.messages);
      dispatch({
        type: 'append',
        conversationId: conversation.id,
        messages: [userMessage, assistantMessage],
        at,
      });
      if (urgency.urgent) {
        onUrgency?.(urgency);
        announce(latest.current.messages.status.urgent, 'assertive');
      }
      await run(conversation.id, assistantMessage.id, {
        conversationId: conversation.id,
        message: text,
        profile,
        language: latest.current.language,
        history,
      });
      return true;
    },
    [run],
  );

  const stop = useCallback(() => {
    const gen = current.current;
    if (!gen) return;
    gen.controller.abort();
    latest.current.dispatch({
      type: 'updateMessage',
      conversationId: gen.conversationId,
      messageId: gen.messageId,
      update: (m) => ({
        ...m,
        status: 'stopped',
        content: m.blocks?.length ? blocksToMarkdown(m.blocks) : m.content,
      }),
    });
    finish(gen.controller);
    latest.current.announce(latest.current.messages.status.stopped);
  }, [finish]);

  const retry = useCallback(
    async (conversationId: string, assistantMessageId: string) => {
      const { conversations, dispatch } = latest.current;
      if (current.current) return;
      const conversation = conversations.find((c) => c.id === conversationId);
      if (!conversation) return;
      const profile = conversationProfile(conversation, latest.current.profile);
      const index = conversation.messages.findIndex((m) => m.id === assistantMessageId);
      const question = conversation.messages[index - 1];
      if (index < 1 || !question || question.role !== 'user') return;
      dispatch({
        type: 'updateMessage',
        conversationId,
        messageId: assistantMessageId,
        update: (m) => ({
          id: m.id,
          role: 'assistant',
          content: '',
          profile,
          createdAt: nowIso(),
          status: 'pending',
        }),
      });
      await run(conversationId, assistantMessageId, {
        conversationId,
        message: question.content,
        profile,
        language: latest.current.language,
        history: buildHistory(conversation.messages.slice(0, index - 1)),
      });
    },
    [run],
  );

  const cancelFor = useCallback(
    (conversationId?: string) => {
      const gen = current.current;
      if (!gen || (conversationId && gen.conversationId !== conversationId)) return;
      gen.controller.abort();
      finish(gen.controller);
    },
    [finish],
  );

  return { generation, send, stop, retry, cancelFor };
}
