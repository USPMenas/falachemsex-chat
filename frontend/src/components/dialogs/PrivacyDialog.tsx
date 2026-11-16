import { Check, Lock } from 'lucide-react';
import { Dialog } from '../common/Dialog';
import type { ChatService } from '../../types/api';
import buttons from '../common/Button.module.css';
import styles from './dialogs.module.css';
import { useT } from '../../i18n';

interface PrivacyDialogProps {
  onClose: () => void;
  serviceMode: ChatService['mode'];
  /** Falso quando o navegador não permite salvar (o histórico só dura até fechar a aba). */
  persistent: boolean;
}

export function PrivacyDialog({ onClose, serviceMode, persistent }: PrivacyDialogProps) {
  const t = useT().privacy;
  const items = [
    t.noAccount,
    t.noData,
    persistent ? t.persistent : t.notPersistent,
    t.delete,
    t.clearing,
    t.sending[serviceMode],
  ];

  return (
    <Dialog title={t.title} onClose={onClose} icon={<Lock size={19} strokeWidth={2.2} />}>
      <ul className={styles.checklist}>
        {items.map((item) => (
          <li key={item}>
            <Check aria-hidden="true" size={18} strokeWidth={2.6} />
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <p className={styles.infoNote}>{t.retention[serviceMode]}</p>
      <div className={styles.actions}>
        <button type="button" className={buttons.primary} onClick={onClose}>
          {t.ok}
        </button>
      </div>
    </Dialog>
  );
}
