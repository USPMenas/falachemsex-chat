import { useT } from '../../i18n';
import styles from './EmptyState.module.css';

/** Estado inicial: apenas o convite, centralizado no espaço livre. */
export function EmptyState() {
  const t = useT().chat;
  return (
    <section aria-labelledby="empty-title" className={styles.empty}>
      <h1 id="empty-title" className={styles.title}>
        {t.emptyTitle}
      </h1>
      <p className={styles.lead}>{t.emptyLead}</p>
      <p className={styles.note}>{t.emptyNote}</p>
    </section>
  );
}
