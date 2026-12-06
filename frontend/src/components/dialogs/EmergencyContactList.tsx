import { useId } from 'react';
import { EMERGENCY_CONTACTS, type EmergencyContact } from '../../data/emergencyContacts';
import { useT } from '../../i18n';
import styles from './EmergencyContactList.module.css';

function ContactLinks({
  contacts,
  label,
  labelledBy,
  compact,
}: {
  contacts: EmergencyContact[];
  label?: string;
  labelledBy?: string;
  compact: boolean;
}) {
  const t = useT().emergency;
  return (
    <ul
      className={`${styles.list} ${compact ? styles.compact : ''}`}
      aria-label={label}
      aria-labelledby={labelledBy}
    >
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

/**
 * Lista de contatos com links tel:. Em computadores sem telefonia, o número continua visível.
 * Completa (diálogo de urgência): todos os contatos, em grupos. Compacta (quadro depois de uma
 * mensagem urgente): só os essenciais, lado a lado, com o 0800 na última linha.
 */
export function EmergencyContactList({ compact = false }: { compact?: boolean }) {
  const t = useT().emergency;
  const baseId = useId();
  if (compact) {
    const contacts = EMERGENCY_CONTACTS.filter((c) => c.callout).sort(
      (a, b) => a.display.length - b.display.length,
    );
    return <ContactLinks contacts={contacts} label={t.listLabel} compact />;
  }
  return (
    <div className={styles.groups} role="group" aria-label={t.listLabel}>
      {(['emergency', 'support'] as const).map((group) => (
        <div key={group}>
          <h3 id={`${baseId}-${group}`} className={styles.groupTitle}>
            {t.groups[group]}
          </h3>
          <ContactLinks
            contacts={EMERGENCY_CONTACTS.filter((c) => c.group === group)}
            labelledBy={`${baseId}-${group}`}
            compact={false}
          />
        </div>
      ))}
    </div>
  );
}
