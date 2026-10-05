import styles from './EmptyState.module.css';

/** Estado inicial: apenas o convite, centralizado no espaço livre. */
export function EmptyState() {
  return (
    <section aria-labelledby="empty-title" className={styles.empty}>
      <h1 id="empty-title" className={styles.title}>
        Como podemos ajudar?
      </h1>
      <p className={styles.lead}>
        Converse de forma anônima sobre substâncias, interações, redução de danos, prevenção e
        cuidados relacionados ao chemsex.
      </p>
    </section>
  );
}
