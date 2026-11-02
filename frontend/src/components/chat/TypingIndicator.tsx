import styles from './Messages.module.css';

export function TypingIndicator() {
  return (
    <div className={styles.typing}>
      <span aria-hidden="true" className={styles.dots}>
        <span />
        <span />
        <span />
      </span>
      <span>Consultando a base de conhecimento…</span>
    </div>
  );
}
