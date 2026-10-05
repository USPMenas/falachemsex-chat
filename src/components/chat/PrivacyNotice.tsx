import { Lock } from 'lucide-react';
import buttons from '../common/Button.module.css';
import styles from './ChatView.module.css';

interface PrivacyNoticeProps {
  onAcknowledge: () => void;
  onLearnMore: () => void;
}

/** Aviso discreto de primeira visita (não é um banner de cookies). */
export function PrivacyNotice({ onAcknowledge, onLearnMore }: PrivacyNoticeProps) {
  return (
    <section aria-label="Aviso de privacidade" className={styles.notice}>
      <span aria-hidden="true" className={styles.noticeIcon}>
        <Lock size={16} strokeWidth={2.2} />
      </span>
      <p className={styles.noticeText}>
        Você não precisa se identificar. Suas conversas ficam salvas apenas neste navegador e podem
        ser apagadas quando quiser.
      </p>
      <div className={styles.noticeActions}>
        <button
          type="button"
          className={`${buttons.secondary} ${buttons.small}`}
          onClick={onLearnMore}
        >
          Saiba mais
        </button>
        <button
          type="button"
          className={`${buttons.primary} ${buttons.small}`}
          onClick={onAcknowledge}
        >
          Entendi
        </button>
      </div>
    </section>
  );
}
