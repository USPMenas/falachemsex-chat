import type { Conversation } from '../../types/chat';
import { AssistantMessage } from './AssistantMessage';
import { EmergencyCallout } from './EmergencyCallout';
import { UserMessage } from './UserMessage';
import { showImmediatePanel } from './urgency';
import { useT } from '../../i18n';
import styles from './Messages.module.css';

interface MessageListProps {
  conversation: Conversation;
  busy: boolean;
  onRetry: (messageId: string) => void;
  onFeedback: (messageId: string, value: 'up' | 'down') => void;
  onCopied: () => void;
}

export function MessageList({
  conversation,
  busy,
  onRetry,
  onFeedback,
  onCopied,
}: MessageListProps) {
  const t = useT();
  return (
    <ol aria-label={t.chat.messagesLabel} className={styles.list}>
      {conversation.messages.map((message, i) => (
        <li key={message.id} className={styles.item}>
          {message.role === 'user' ? (
            <>
              <UserMessage message={message} />
              {showImmediatePanel(message, conversation.messages[i + 1]) && <EmergencyCallout />}
            </>
          ) : (
            <AssistantMessage
              message={message}
              busy={busy}
              onRetry={() => onRetry(message.id)}
              onFeedback={(value) => onFeedback(message.id, value)}
              onCopied={onCopied}
            />
          )}
        </li>
      ))}
    </ol>
  );
}
