import { useId } from 'react';
import { Dialog } from '../common/Dialog';
import type { ConfirmRequest } from '../../app/providers/contexts';
import buttons from '../common/Button.module.css';
import styles from './dialogs.module.css';

export function ConfirmationDialog({
  request,
  onClose,
}: {
  request: ConfirmRequest;
  onClose: () => void;
}) {
  const descId = useId();
  return (
    <Dialog
      title={request.title}
      onClose={onClose}
      role="alertdialog"
      describedBy={descId}
      size="sm"
      showCloseButton={false}
      initialFocus="[data-cancel]"
    >
      <p id={descId} className={styles.confirmText}>
        {request.description}
      </p>
      <div className={styles.actions}>
        <button type="button" data-cancel className={buttons.secondary} onClick={onClose}>
          Cancelar
        </button>
        <button
          type="button"
          className={buttons.danger}
          onClick={() => {
            onClose();
            request.onConfirm();
          }}
        >
          {request.confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
