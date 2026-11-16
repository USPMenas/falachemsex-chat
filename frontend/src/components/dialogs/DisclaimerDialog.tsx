import { Info } from 'lucide-react';
import { Dialog } from '../common/Dialog';
import { SafeLink } from '../chat/SafeLink';
import { PORTARIA_1028_URL } from '../../data/disclaimer';
import buttons from '../common/Button.module.css';
import styles from './dialogs.module.css';
import { useT } from '../../i18n';

interface DisclaimerDialogProps {
  onClose: () => void;
}

/**
 * Nota de esclarecimento: abre sozinha na primeira visita (e quando o texto muda) e fica
 * disponível pela barra lateral. Os números de urgência vêm primeiro, porque o diálogo cobre o
 * botão "Preciso de ajuda urgente" enquanto estiver aberto (e no celular o fim da nota fica fora
 * da tela).
 */
export function DisclaimerDialog({ onClose }: DisclaimerDialogProps) {
  const t = useT().disclaimer;
  return (
    <Dialog title={t.title} onClose={onClose} icon={<Info size={20} strokeWidth={2.2} />}>
      <p className={styles.dangerNote}>{t.emergency}</p>
      {t.paragraphs.map((paragraph) => (
        <p key={paragraph} className={styles.bodyText}>
          {paragraph}
        </p>
      ))}
      <p className={styles.legalNote}>
        <strong>{t.legal.title}</strong> {t.legal.text}{' '}
        <SafeLink href={PORTARIA_1028_URL}>{t.legal.link}</SafeLink>
      </p>
      <p className={styles.infoNote}>{t.support}</p>
      <div className={styles.actions}>
        <button type="button" className={buttons.primary} onClick={onClose}>
          {t.ok}
        </button>
      </div>
    </Dialog>
  );
}
