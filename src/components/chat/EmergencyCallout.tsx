import { useId } from 'react';
import { AlertTriangle } from 'lucide-react';
import { EMERGENCY_MAIN_MESSAGE } from '../../data/emergencyContacts';
import { EmergencyContactList } from '../dialogs/EmergencyContactList';
import styles from './Messages.module.css';

/**
 * Painel de emergência exibido IMEDIATAMENTE quando a triagem local suspeita de urgência,
 * antes de qualquer resposta da API. Não afirma nada sobre o estado real da pessoa.
 */
export function EmergencyCallout() {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={styles.callout}>
      <h3 id={titleId} className={styles.calloutTitle}>
        <AlertTriangle aria-hidden="true" size={20} strokeWidth={2.2} />
        Se alguém corre risco agora, ligue 192
      </h3>
      <p className={styles.calloutText}>{EMERGENCY_MAIN_MESSAGE}</p>
      <EmergencyContactList compact />
      <p className={styles.calloutFine}>
        Este chat é educativo: ele não acompanha a situação em tempo real e não substitui o
        atendimento do SAMU.
      </p>
    </section>
  );
}
