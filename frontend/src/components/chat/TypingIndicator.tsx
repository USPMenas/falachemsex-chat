import { useT } from '../../i18n';
import styles from './Messages.module.css';

export function TypingIndicator() {
  const t = useT();
  return (
    <div className={styles.typing}>
      <span aria-hidden="true" className={styles.dots}>
        <span />
        <span />
        <span />
      </span>
      <span>{t.chat.typing}</span>
    </div>
  );
}
