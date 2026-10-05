import type { ReactNode } from 'react';
import { isExternalHttpUrl, safeUrl } from '../../utils/url';

interface SafeLinkProps {
  href: string | undefined;
  children: ReactNode;
  className?: string;
}

/** Link que só aceita protocolos seguros; externos abrem em nova aba com noopener/noreferrer. */
export function SafeLink({ href, children, className }: SafeLinkProps) {
  const url = safeUrl(href);
  if (!url) return <span className={className}>{children}</span>;
  if (!isExternalHttpUrl(url)) {
    return (
      <a href={url} className={className}>
        {children}
      </a>
    );
  }
  return (
    <a href={url} className={className} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="visually-hidden"> (abre em nova aba)</span>
    </a>
  );
}
