import type { ReactNode } from 'react';
import { isExternalHttpUrl, safeUrl } from '../../utils/url';
import { useT } from '../../i18n';

interface SafeLinkProps {
  href: string | undefined;
  children: ReactNode;
  className?: string;
  lang?: string;
}

/** Link que só aceita protocolos seguros; externos abrem em nova aba com noopener/noreferrer. */
export function SafeLink({ href, children, className, lang }: SafeLinkProps) {
  const t = useT();
  const url = safeUrl(href);
  if (!url)
    return (
      <span className={className} lang={lang}>
        {children}
      </span>
    );
  if (!isExternalHttpUrl(url)) {
    return (
      <a href={url} className={className} lang={lang}>
        {children}
      </a>
    );
  }
  return (
    <a href={url} className={className} lang={lang} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="visually-hidden" lang={t.locale}>
        {' '}
        {t.common.opensInNewTab}
      </span>
    </a>
  );
}
