import { EMERGENCY_CONTACTS } from '../../data/emergencyContacts';
import { useT } from '../../i18n';
import styles from './EmergencyContactList.module.css';

/** Lista de contatos com links tel:. Em computadores sem telefonia, o número continua visível. */
export function EmergencyContactList({ compact = false }: { compact?: boolean }) {
  const t = useT().emergency;
  // No modo compacto, os números curtos ficam lado a lado e o 0800 ocupa a última linha.
  const contacts = compact
    ? [...EMERGENCY_CONTACTS].sort((a, b) => a.display.length - b.display.length)
    : EMERGENCY_CONTACTS;
  return (
    <ul className={`${styles.list} ${compact ? styles.compact : ''}`} aria-label={t.listLabel}>
      {contacts.map((contact) => {
        const { name, description } = t.contacts[contact.id];
        return (
          <li key={contact.id} className={contact.display.length > 4 ? styles.wide : undefined}>
            <a
              href={`tel:${contact.tel}`}
              className={contact.primary ? styles.primary : styles.contact}
              aria-label={t.call(name, description, contact.display)}
            >
              <span className={styles.label}>
                <strong>{name}</strong>
                <span className={styles.description}>{description}</span>
              </span>
              <span className={contact.display.length > 4 ? styles.numberLong : styles.number}>
                {contact.display}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
