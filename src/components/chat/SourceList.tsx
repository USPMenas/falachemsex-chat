import type { Citation } from '../../types/chat';
import { SafeLink } from './SafeLink';
import styles from './SourceList.module.css';

function citationMeta(citation: Citation): string {
  const authors = citation.authors?.length ? citation.authors.join(', ') : undefined;
  const tail = [citation.publisher, citation.year].filter(Boolean).join(', ');
  return [authors, tail].filter(Boolean).join(' · ');
}

export function SourceList({ citations, id }: { citations: Citation[]; id: string }) {
  const illustrative = citations.some((c) => c.illustrative);
  return (
    <div id={id} className={styles.sources}>
      <div className={styles.header}>
        <h4 className={styles.title}>Fontes consultadas</h4>
        {illustrative && (
          <span className={styles.badge}>Referências ilustrativas (demonstração)</span>
        )}
      </div>
      <ol className={styles.list}>
        {citations.map((citation, index) => {
          const meta = citationMeta(citation);
          return (
            <li key={citation.id} className={styles.item}>
              <span aria-hidden="true" className={styles.number}>
                {index + 1}
              </span>
              <div className={styles.body}>
                {citation.url ? (
                  <SafeLink href={citation.url} className={styles.citationTitle}>
                    {citation.title}
                  </SafeLink>
                ) : (
                  <span className={styles.citationTitle}>{citation.title}</span>
                )}
                {meta && <span className={styles.meta}>{meta}</span>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
