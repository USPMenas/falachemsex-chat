import { useLayoutEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useChatContext, usePreferencesContext, useUi } from '../../app/providers/contexts';
import type { UserProfile } from '../../types/chat';
import { EmptyState } from './EmptyState';
import { MessageComposer } from './MessageComposer';
import { MessageList } from './MessageList';
import { PrivacyNotice } from './PrivacyNotice';
import { ProfileSelector } from './ProfileSelector';
import styles from './ChatView.module.css';

const NEW_CONVERSATION_KEY = '__new__';
const STICK_THRESHOLD = 80;

export function ChatView() {
  const chat = useChatContext();
  const ui = useUi();
  const { preferences, update } = usePreferencesContext();
  const conversation = chat.activeConversation;
  const messages = conversation?.messages ?? [];
  const hasMessages = messages.length > 0;
  const generating = chat.generation !== null;

  // Rascunhos por conversa, somente em memória (não persistidos: podem conter dados sensíveis).
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftKey = chat.activeConversationId ?? NEW_CONVERSATION_KEY;
  const draft = drafts[draftKey] ?? '';
  const setDraft = (value: string) => setDrafts((prev) => ({ ...prev, [draftKey]: value }));

  // O perfil é escolhido antes da primeira pergunta; depois o seletor some
  // e a conversa inteira usa o mesmo perfil (indicado em cada resposta).
  const changeProfile = (profile: UserProfile) => update({ profile });

  const send = (text: string) => {
    setDrafts((prev) => ({ ...prev, [draftKey]: '' }));
    void chat.send(text);
  };

  /* ---------- Rolagem ---------- */
  const scrollRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const lastConversation = useRef<string | null>(null);
  const lastCount = useRef(0);
  const last = messages[messages.length - 1];
  const signature = `${messages.length}:${last?.status ?? ''}:${last?.blocks?.length ?? 0}`;

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const conversationChanged = lastConversation.current !== (conversation?.id ?? null);
    const grew = messages.length > lastCount.current;
    lastConversation.current = conversation?.id ?? null;
    lastCount.current = messages.length;
    const justSent = last?.status === 'pending';
    if (messages.length === 0 || (conversationChanged && !justSent)) {
      el.scrollTop = 0;
      stick.current = false;
    } else if (grew || justSent) {
      el.scrollTop = el.scrollHeight;
      stick.current = true;
    } else if (stick.current) {
      el.scrollTop = el.scrollHeight;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a assinatura resume as mudanças relevantes
  }, [signature, conversation?.id]);

  return (
    <main className={styles.main} id="conteudo">
      {ui.toast && (
        <div className={styles.toast} aria-hidden="true">
          <Check size={16} strokeWidth={2.6} />
          <span>{ui.toast}</span>
        </div>
      )}

      <div
        ref={scrollRef}
        className={styles.scroll}
        onScroll={(event) => {
          const el = event.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD;
        }}
      >
        <div className={`${styles.column} ${hasMessages ? '' : styles.columnEmpty}`}>
          {!hasMessages && <ProfileSelector value={preferences.profile} onChange={changeProfile} />}
          {conversation && hasMessages ? (
            <MessageList
              conversation={conversation}
              busy={generating}
              onRetry={(messageId) => void chat.retry(conversation.id, messageId)}
              onFeedback={(messageId, value) => chat.setFeedback(conversation.id, messageId, value)}
              onCopied={() => ui.announce('Resposta copiada.')}
            />
          ) : (
            <EmptyState />
          )}
        </div>
      </div>

      <div className={styles.bottom}>
        <div className={styles.bottomInner}>
          {chat.serviceMode === 'direct' && (
            <p className={styles.devBanner}>
              Modo de desenvolvimento: respostas geradas pela OpenAI a partir da pasta{' '}
              <code>knowledge/</code>. Não use dados pessoais reais.
            </p>
          )}
          {!ui.privacyAcknowledged && (
            <PrivacyNotice
              onAcknowledge={ui.acknowledgePrivacy}
              onLearnMore={() => {
                ui.acknowledgePrivacy();
                ui.openPrivacy();
              }}
            />
          )}
          <MessageComposer
            value={draft}
            onChange={setDraft}
            onSend={send}
            onStop={chat.stop}
            generating={generating}
          />
        </div>
      </div>
    </main>
  );
}
