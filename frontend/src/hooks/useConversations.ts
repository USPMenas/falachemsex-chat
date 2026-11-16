import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import type { Conversation, Message } from '../types/chat';
import type { KeyValueStore } from '../services/storage/storageDriver';
import {
  attachDebugTraces,
  debugSignature,
  loadDebugTraces,
  saveDebugTraces,
} from '../services/storage/debugStorage';
import {
  loadConversations,
  saveConversations,
  sortByUpdated,
  type ConversationState,
} from '../services/storage/conversationStorage';
import { RENAME_MAX } from '../utils/text';

export type ConversationAction =
  | { type: 'create'; conversation: Conversation }
  | { type: 'select'; id: string | null }
  | { type: 'rename'; id: string; title: string }
  | { type: 'delete'; id: string }
  | { type: 'deleteAll' }
  | { type: 'append'; conversationId: string; messages: Message[]; at: string }
  | {
      type: 'updateMessage';
      conversationId: string;
      messageId: string;
      update: (message: Message) => Message;
      /** Atualiza `updatedAt` da conversa (reordena a lista). */
      touchAt?: string;
    };

function mapConversation(
  state: ConversationState,
  id: string,
  fn: (c: Conversation) => Conversation,
): ConversationState {
  let changed = false;
  const conversations = state.conversations.map((c) => {
    if (c.id !== id) return c;
    changed = true;
    return fn(c);
  });
  return changed ? { ...state, conversations } : state;
}

export function conversationsReducer(
  state: ConversationState,
  action: ConversationAction,
): ConversationState {
  switch (action.type) {
    case 'create':
      return {
        conversations: [action.conversation, ...state.conversations],
        activeConversationId: action.conversation.id,
      };
    case 'select':
      if (action.id !== null && !state.conversations.some((c) => c.id === action.id)) return state;
      return { ...state, activeConversationId: action.id };
    case 'rename': {
      const title = action.title.replace(/\s+/g, ' ').trim().slice(0, RENAME_MAX);
      if (!title) return state;
      return mapConversation(state, action.id, (c) => ({ ...c, title }));
    }
    case 'delete':
      return {
        conversations: state.conversations.filter((c) => c.id !== action.id),
        activeConversationId:
          state.activeConversationId === action.id ? null : state.activeConversationId,
      };
    case 'deleteAll':
      return { conversations: [], activeConversationId: null };
    case 'append':
      return mapConversation(state, action.conversationId, (c) => ({
        ...c,
        updatedAt: action.at,
        messages: [...c.messages, ...action.messages],
      }));
    case 'updateMessage':
      return mapConversation(state, action.conversationId, (c) => ({
        ...c,
        updatedAt: action.touchAt ?? c.updatedAt,
        messages: c.messages.map((m) => (m.id === action.messageId ? action.update(m) : m)),
      }));
  }
}

export interface ConversationsApi {
  /** Ordenadas da atualização mais recente para a mais antiga. */
  conversations: Conversation[];
  activeConversation: Conversation | null;
  activeConversationId: string | null;
  dispatch: (action: ConversationAction) => void;
  select: (id: string | null) => void;
  rename: (id: string, title: string) => void;
  persistent: boolean;
}

export function useConversations(
  store: KeyValueStore,
  /** Chamado quando uma gravação falha (quota excedida, armazenamento bloqueado). */
  onStorageIssue?: (reason: 'quota' | 'unavailable') => void,
  /** Onde ficam os rastros do pipeline (modo dev): o sessionStorage. Sem ele, só na memória. */
  sessionStore?: KeyValueStore,
): ConversationsApi {
  const [state, dispatch] = useReducer(conversationsReducer, store, (s) => {
    const loaded = loadConversations(s);
    return sessionStore
      ? {
          ...loaded,
          conversations: attachDebugTraces(loaded.conversations, loadDebugTraces(sessionStore)),
        }
      : loaded;
  });
  const savedTraces = useRef(debugSignature(state.conversations));
  const onIssue = useRef(onStorageIssue);
  const lastIssue = useRef<string | null>(null);
  useEffect(() => {
    onIssue.current = onStorageIssue;
  });
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const result = saveConversations(store, state);
    const issue = result.ok ? null : result.reason;
    // Avisa uma vez por tipo de problema, não a cada gravação.
    if (issue && issue !== lastIssue.current) onIssue.current?.(issue);
    lastIssue.current = issue;
    // Os rastros não mudam depois de chegar: só grava quando entra ou sai algum.
    const signature = debugSignature(state.conversations);
    if (sessionStore && signature !== savedTraces.current) {
      saveDebugTraces(sessionStore, state.conversations);
      savedTraces.current = signature;
    }
  }, [store, sessionStore, state]);

  const conversations = useMemo(() => sortByUpdated(state.conversations), [state.conversations]);
  const activeConversation = useMemo(
    () => state.conversations.find((c) => c.id === state.activeConversationId) ?? null,
    [state.conversations, state.activeConversationId],
  );

  const select = useCallback((id: string | null) => dispatch({ type: 'select', id }), []);
  const rename = useCallback(
    (id: string, title: string) => dispatch({ type: 'rename', id, title }),
    [],
  );

  return {
    conversations,
    activeConversation,
    activeConversationId: state.activeConversationId,
    dispatch,
    select,
    rename,
    persistent: store.persistent,
  };
}
