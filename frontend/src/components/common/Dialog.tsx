import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useT } from '../../i18n';
import styles from './Dialog.module.css';

export interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Ícone decorativo ao lado do título. */
  icon?: ReactNode;
  iconTone?: 'danger' | 'lilac';
  /** `alertdialog` para confirmações destrutivas. */
  role?: 'dialog' | 'alertdialog';
  /** id do elemento que descreve o diálogo (aria-describedby). */
  describedBy?: string;
  size?: 'sm' | 'md' | 'full';
  /** Seletor do elemento que recebe o foco inicial. */
  initialFocus?: string;
  showCloseButton?: boolean;
}

/** Diálogo modal acessível: focus trap, Escape, clique no fundo e devolução de foco. */
export function Dialog({
  title,
  onClose,
  children,
  icon,
  iconTone = 'lilac',
  role = 'dialog',
  describedBy,
  size = 'md',
  initialFocus,
  showCloseButton = true,
}: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const t = useT();
  const titleId = useId();
  useFocusTrap(ref, true, { onEscape: onClose, initialFocus });

  return createPortal(
    // Clique no fundo é atalho de mouse; o teclado usa Escape e o botão Fechar.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className={styles.overlay}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={`${styles.dialog} ${size === 'sm' ? styles.sm : size === 'full' ? styles.full : ''}`}
      >
        <div className={styles.header}>
          <div className={styles.titleRow}>
            {icon && (
              <span aria-hidden="true" className={`${styles.icon} ${styles[iconTone]}`}>
                {icon}
              </span>
            )}
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
          </div>
          {showCloseButton && (
            <button
              type="button"
              className={styles.close}
              onClick={onClose}
              aria-label={t.dialog.close}
            >
              <X aria-hidden="true" size={18} strokeWidth={2.4} />
            </button>
          )}
        </div>
        <div className={styles.body}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
