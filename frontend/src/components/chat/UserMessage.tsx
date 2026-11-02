import type { Message } from '../../types/chat';
import styles from './Messages.module.css';

export function UserMessage({ message }: { message: Message }) {
  return (
    <div className={styles.userRow}>
      <p className={styles.userBubble}>
        <span className="visually-hidden">Você: </span>
        {message.content}
      </p>
    </div>
  );
}
