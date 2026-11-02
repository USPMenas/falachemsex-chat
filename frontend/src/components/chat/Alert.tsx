import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, Info, Phone } from 'lucide-react';
import styles from './Alert.module.css';

export type AlertLevel = 'info' | 'attention' | 'urgent';

const PREFIX: Record<AlertLevel, string> = {
  info: 'Informação',
  attention: 'Atenção',
  urgent: 'Urgência',
};

interface AlertProps {
  level: AlertLevel;
  title: string;
  children?: ReactNode;
  /** Mostra o botão "Ligar para o SAMU · 192" (padrão para urgência). */
  callToAction?: boolean;
}

/**
 * Alerta dentro de uma resposta. O nível é transmitido por ícone distinto, rótulo acessível
 * (aria-label) e, na urgência, pelo prefixo escrito — não apenas pela cor.
 */
export function Alert({ level, title, children, callToAction = level === 'urgent' }: AlertProps) {
  const Icon = level === 'urgent' ? AlertTriangle : level === 'attention' ? AlertCircle : Info;
  return (
    <div role="note" aria-label={PREFIX[level]} className={`${styles.alert} ${styles[level]}`}>
      <div className={styles.heading}>
        <Icon aria-hidden="true" size={20} strokeWidth={2.2} />
        <strong>{level === 'urgent' ? `${PREFIX[level]}: ${title}` : title}</strong>
      </div>
      {children && <div className={styles.body}>{children}</div>}
      {callToAction && (
        <a href="tel:192" className={styles.call}>
          <Phone aria-hidden="true" size={17} strokeWidth={2.2} />
          Ligar para o SAMU · 192
        </a>
      )}
    </div>
  );
}
