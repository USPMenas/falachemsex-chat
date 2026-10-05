import { useId } from 'react';
import { Phone } from 'lucide-react';
import { Dialog } from '../common/Dialog';
import { EmergencyContactList } from './EmergencyContactList';
import { EMERGENCY_DISCLAIMER, EMERGENCY_MAIN_MESSAGE } from '../../data/emergencyContacts';
import styles from './dialogs.module.css';

export function EmergencyDialog({ onClose }: { onClose: () => void }) {
  const descId = useId();
  return (
    <Dialog
      title="Precisa de ajuda agora?"
      onClose={onClose}
      icon={<Phone size={20} strokeWidth={2.2} />}
      iconTone="danger"
      describedBy={descId}
      size="md"
    >
      <p id={descId} className={styles.dangerNote}>
        {EMERGENCY_MAIN_MESSAGE}
      </p>
      <EmergencyContactList />
      <p className={styles.fineprint}>{EMERGENCY_DISCLAIMER}</p>
    </Dialog>
  );
}
