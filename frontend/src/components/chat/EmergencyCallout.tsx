import { useId } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useT } from '../../i18n';
import { EmergencyContactList } from '../dialogs/EmergencyContactList';
import styles from './Messages.module.css';

/**
 * Painel de emergência exibido IMEDIATAMENTE quando a triagem local suspeita de urgência,
 * antes de qualquer resposta da API. Não afirma nada sobre o estado real da pessoa.
 */
export function EmergencyCallout() {
  const titleId = useId();
  const t = useT().emergency;
  return (
    <section aria-labelledby={titleId} className={styles.callout}>
      <h3 id={titleId} className={styles.calloutTitle}>
        <AlertTriangle aria-hidden="true" size={20} strokeWidth={2.2} />
        {t.calloutTitle}
      </h3>
      <p className={styles.calloutText}>{t.mainMessage}</p>
      <EmergencyContactList compact />
      <p className={styles.calloutFine}>{t.calloutFine}</p>
    </section>
  );
}
