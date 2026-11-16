import { HelpCircle } from 'lucide-react';
import { Dialog } from '../common/Dialog';
import { PROFILE_OPTIONS } from '../../data/profiles';
import buttons from '../common/Button.module.css';
import styles from './dialogs.module.css';
import { useT } from '../../i18n';

interface HelpDialogProps {
  onClose: () => void;
  onOpenPrivacy: () => void;
  onOpenEmergency: () => void;
}

/** "Como usar": guia curto da plataforma, aberto pelo botão (?) do cabeçalho. */
export function HelpDialog({ onClose, onOpenPrivacy, onOpenEmergency }: HelpDialogProps) {
  const all = useT();
  const t = all.help;
  return (
    <Dialog title={t.title} onClose={onClose} icon={<HelpCircle size={20} strokeWidth={2.2} />}>
      <p className={styles.infoNote}>{t.intro}</p>

      <ol className={styles.steps}>
        <li>
          <strong>{t.chooseTitle}</strong>
          <ul>
            {PROFILE_OPTIONS.map(({ value }) => (
              <li key={value}>
                <strong>{all.profile.options[value].label}:</strong>{' '}
                {all.profile.options[value].description.toLowerCase()}
              </li>
            ))}
          </ul>
          {t.chooseAfter}
        </li>
        <li>{t.ask}</li>
        <li>{t.read}</li>
        <li>{t.history}</li>
        <li>{t.adjust}</li>
      </ol>

      <p className={styles.dangerNote}>{t.danger}</p>

      <div className={styles.actions}>
        <button type="button" className={buttons.secondary} onClick={onOpenPrivacy}>
          {t.privacy}
        </button>
        <button type="button" className={buttons.danger} onClick={onOpenEmergency}>
          {t.emergency}
        </button>
        <button type="button" className={buttons.primary} onClick={onClose}>
          {t.ok}
        </button>
      </div>
    </Dialog>
  );
}
