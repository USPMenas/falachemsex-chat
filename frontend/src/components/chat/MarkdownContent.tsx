import Markdown, { type Components } from 'react-markdown';
import { safeUrl } from '../../utils/url';
import { remarkAlerts, type AlertMarker } from './remarkAlerts';
import { Alert } from './Alert';
import { SafeLink } from './SafeLink';
import styles from './MarkdownContent.module.css';
import { useT, type Messages } from '../../i18n';

// The urgent Alert already writes "Urgência: " before its title, so the title can't repeat it.
// Neutral wording: the callout may be about 192 (SAMU) or 188 (CVV).
const makeComponents = (titles: Messages['alerts']['markdownTitles']): Components => ({
  // Títulos do modelo nunca competem com a hierarquia da página.
  h1: ({ children }) => <h3 className={styles.heading}>{children}</h3>,
  h2: ({ children }) => <h3 className={styles.heading}>{children}</h3>,
  h3: ({ children }) => <h3 className={styles.heading}>{children}</h3>,
  h4: ({ children }) => <h4 className={styles.subheading}>{children}</h4>,
  a: ({ href, children }) => <SafeLink href={href}>{children}</SafeLink>,
  blockquote: ({ children, ...props }) => {
    const level = (props as Record<string, unknown>)['data-alert'] as AlertMarker | undefined;
    if (level) {
      return (
        <Alert level={level} title={titles[level]}>
          {children}
        </Alert>
      );
    }
    return <blockquote className={styles.quote}>{children}</blockquote>;
  },
});

const componentsCache = new Map<Messages['alerts']['markdownTitles'], Components>();

/**
 * Markdown seguro para respostas da API:
 * - HTML bruto é ignorado (`skipHtml`), nada é injetado com innerHTML;
 * - URLs passam por `safeUrl` (bloqueia javascript:, data: etc.);
 * - imagens são removidas (evita rastreamento por pixels externos);
 * - alertas no formato `> [!WARNING]`, `> [!CAUTION]`, `> [!NOTE]` viram componentes de alerta.
 */
export function MarkdownContent({ content }: { content: string }) {
  const titles = useT().alerts.markdownTitles;
  let components = componentsCache.get(titles);
  if (!components) {
    components = makeComponents(titles);
    componentsCache.set(titles, components);
  }
  return (
    <div className={styles.markdown}>
      <Markdown
        skipHtml
        remarkPlugins={[remarkAlerts]}
        urlTransform={(url) => safeUrl(url) ?? ''}
        disallowedElements={['img']}
        unwrapDisallowed
        components={components}
      >
        {content}
      </Markdown>
    </div>
  );
}
