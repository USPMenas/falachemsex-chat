import { Lock } from 'lucide-react';
import buttons from '../common/Button.module.css';
import styles from './ChatView.module.css';
import { useT } from '../../i18n';

interface PrivacyNoticeProps {
  onAcknowledge: () => void;
  onLearnMore: () => void;
}

/** Aviso discreto de primeira visita (não é um banner de cookies). */
export function PrivacyNotice({ onAcknowledge, onLearnMore }: PrivacyNoticeProps) {
  const t = useT().privacyNotice;
  return (
    <section aria-label={t.label} className={styles.notice}>
      <span aria-hidden="true" className={styles.noticeIcon}>
        <Lock size={16} strokeWidth={2.2} />
      </span>
      <p className={styles.noticeText}>{t.text}</p>
      <div className={styles.noticeActions}>
        <button
          type="button"
          className={`${buttons.secondary} ${buttons.small}`}
          onClick={onLearnMore}
        >
          {t.learnMore}
        </button>
        <button
          type="button"
          className={`${buttons.primary} ${buttons.small}`}
          onClick={onAcknowledge}
        >
          {t.ok}
        </button>
      </div>
    </section>
  );
}
