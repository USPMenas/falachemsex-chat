import { useId } from 'react';
import { Phone } from 'lucide-react';
import { Dialog } from '../common/Dialog';
import { EmergencyContactList } from './EmergencyContactList';
import { useT } from '../../i18n';
import styles from './dialogs.module.css';

export function EmergencyDialog({ onClose }: { onClose: () => void }) {
  const descId = useId();
  const t = useT().emergency;
  return (
    <Dialog
      title={t.dialogTitle}
      onClose={onClose}
      icon={<Phone size={20} strokeWidth={2.2} />}
      iconTone="danger"
      describedBy={descId}
      size="md"
    >
      <div id={descId} className={styles.dangerNote}>
        <p>{t.dialogLead}</p>
        <ul className={styles.signs}>
          {t.dialogSigns.map((sign) => (
            <li key={sign}>{sign}</li>
          ))}
        </ul>
        <p>{t.dialogDontWait}</p>
      </div>
      <EmergencyContactList />
      <p className={styles.fineprint}>{t.disclaimer}</p>
    </Dialog>
  );
}
