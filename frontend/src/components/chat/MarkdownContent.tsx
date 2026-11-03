import Markdown, { type Components } from 'react-markdown';
import { safeUrl } from '../../utils/url';
import { remarkAlerts, type AlertMarker } from './remarkAlerts';
import { Alert } from './Alert';
import { SafeLink } from './SafeLink';
import styles from './MarkdownContent.module.css';

// The urgent Alert already writes "Urgência: " before its title, so the title can't repeat it.
// Neutral wording: the callout may be about 192 (SAMU) or 188 (CVV).
const ALERT_TITLES: Record<AlertMarker, string> = {
  info: 'Informação',
  attention: 'Atenção',
  urgent: 'procure ajuda agora',
};

const components: Components = {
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
        <Alert level={level} title={ALERT_TITLES[level]}>
          {children}
        </Alert>
      );
    }
    return <blockquote className={styles.quote}>{children}</blockquote>;
  },
};

/**
 * Markdown seguro para respostas da API:
 * - HTML bruto é ignorado (`skipHtml`), nada é injetado com innerHTML;
 * - URLs passam por `safeUrl` (bloqueia javascript:, data: etc.);
 * - imagens são removidas (evita rastreamento por pixels externos);
 * - alertas no formato `> [!WARNING]`, `> [!CAUTION]`, `> [!NOTE]` viram componentes de alerta.
 */
export function MarkdownContent({ content }: { content: string }) {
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
