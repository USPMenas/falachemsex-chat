import { ArrowUpRight, ChevronDown } from 'lucide-react';
import type { ContentBlock, UserProfile } from '../../types/chat';
import { Alert } from './Alert';
import { SafeLink } from './SafeLink';
import { useT } from '../../i18n';
import styles from './ContentBlocks.module.css';

/** Renderiza blocos estruturados. Todo texto é inserido como texto (nunca como HTML). */
export function ContentBlocks({
  blocks,
  profile,
}: {
  blocks: ContentBlock[];
  profile?: UserProfile;
}) {
  return (
    <>
      {blocks.map((block, index) => (
        <Block key={index} block={block} profile={profile} />
      ))}
    </>
  );
}

function Block({ block, profile }: { block: ContentBlock; profile?: UserProfile }) {
  const t = useT().blocks;
  switch (block.type) {
    case 'summary':
      return (
        <div className={styles.summary}>
          <span className={styles.summaryLabel}>
            {profile === 'health-professional' ? t.clinicalSummary : t.summary}
          </span>
          <p className={styles.summaryText}>{block.text}</p>
        </div>
      );
    case 'paragraph':
      return <p className={styles.paragraph}>{block.text}</p>;
    case 'heading':
      return <h3 className={styles.heading}>{block.text}</h3>;
    case 'list':
      return (
        <ul className={styles.list}>
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      );
    case 'steps':
      return (
        <ol className={styles.steps}>
          {block.items.map((item, i) => (
            <li key={i}>
              <span aria-hidden="true" className={styles.stepNumber}>
                {i + 1}
              </span>
              <span>
                <span className="visually-hidden">{t.step(i + 1)}</span>
                {item}
              </span>
            </li>
          ))}
        </ol>
      );
    case 'alert':
      return (
        <Alert level={block.level} title={block.title}>
          {block.text && <p>{block.text}</p>}
          {block.items && block.items.length > 0 && (
            <ul>
              {block.items.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          )}
        </Alert>
      );
    case 'details':
      return (
        <details className={styles.details}>
          <summary className={styles.detailsSummary}>
            <span>{block.title}</span>
            <ChevronDown
              aria-hidden="true"
              size={18}
              strokeWidth={2.2}
              className={styles.chevron}
            />
          </summary>
          <ul className={styles.detailsList}>
            {block.items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </details>
      );
    case 'links':
      return (
        <div className={styles.links}>
          <span className={styles.linksLabel}>{t.readMore}</span>
          <ul className={styles.linkList}>
            {block.items.map((link, i) => (
              <li key={i}>
                <SafeLink href={link.href} className={styles.linkChip}>
                  <span
                    aria-hidden="true"
                    className={`${styles.linkIcon} ${styles[link.tone ?? 'sky']}`}
                  >
                    <ArrowUpRight size={15} strokeWidth={2.4} />
                  </span>
                  {link.label}
                </SafeLink>
              </li>
            ))}
          </ul>
        </div>
      );
  }
}
