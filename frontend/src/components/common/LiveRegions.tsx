import styles from './LiveRegions.module.css';

export interface LiveMessage {
  polite: string;
  assertive: string;
  /** Incrementado a cada anúncio para que mensagens repetidas sejam lidas de novo. */
  id: number;
}

/** Regiões aria-live sempre presentes no DOM (precisam existir antes do conteúdo mudar). */
export function LiveRegions({ live }: { live: LiveMessage }) {
  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" className={styles.visuallyHidden}>
        <span key={`p${live.id}`}>{live.polite}</span>
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className={styles.visuallyHidden}>
        <span key={`a${live.id}`}>{live.assertive}</span>
      </div>
    </>
  );
}
