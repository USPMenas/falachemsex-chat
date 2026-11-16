import type { Message } from '../../types/chat';
import { useT } from '../../i18n';
import styles from './Messages.module.css';

export function UserMessage({ message }: { message: Message }) {
  const t = useT();
  return (
    <div className={styles.userRow}>
      <p className={styles.userBubble}>
        <span className="visually-hidden">{t.chat.you}</span>
        {message.content}
      </p>
    </div>
  );
}
