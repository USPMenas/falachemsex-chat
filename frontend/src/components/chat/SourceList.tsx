import { useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Citation } from '../../types/chat';
import { MarkdownContent } from './MarkdownContent';
import { SafeLink } from './SafeLink';
import { useT } from '../../i18n';
import styles from './SourceList.module.css';

function citationMeta(citation: Citation): string {
  const authors = citation.authors?.length ? citation.authors.join(', ') : undefined;
  const tail = [citation.publisher, citation.year].filter(Boolean).join(', ');
  return [authors, tail].filter(Boolean).join(' · ');
}

/** "Ver trecho": o texto que o modelo leu desta fonte, fechado por padrão. */
function Excerpt({ text, title }: { text: string; title: string }) {
  const t = useT().sources;
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        className={styles.excerptToggle}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? (
          <ChevronUp aria-hidden="true" size={15} />
        ) : (
          <ChevronDown aria-hidden="true" size={15} />
        )}
        {open ? t.hideExcerpt : t.showExcerpt}
      </button>
      {open && (
        // Scrolls when long: focusable so it can be scrolled from the keyboard.
        <div
          id={id}
          className={styles.excerpt}
          role="region"
          aria-label={t.excerpt(title)}
          // O material é em português, qualquer que seja o idioma da interface.
          lang="pt-BR"
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
        >
          <MarkdownContent content={text} />
        </div>
      )}
    </>
  );
}

export function SourceList({ citations, id }: { citations: Citation[]; id: string }) {
  const t = useT().sources;
  const illustrative = citations.some((c) => c.illustrative);
  return (
    <div id={id} className={styles.sources}>
      <div className={styles.header}>
        <h4 className={styles.title}>{t.title}</h4>
        {illustrative && <span className={styles.badge}>{t.illustrative}</span>}
      </div>
      {t.languageNote && <p className={styles.languageNote}>{t.languageNote}</p>}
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
                  <SafeLink href={citation.url} className={styles.citationTitle} lang="pt-BR">
                    {citation.title}
                  </SafeLink>
                ) : (
                  <span className={styles.citationTitle} lang="pt-BR">
                    {citation.title}
                  </span>
                )}
                {meta && <span className={styles.meta}>{meta}</span>}
                {citation.excerpt && <Excerpt text={citation.excerpt} title={citation.title} />}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
