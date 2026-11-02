const ALLOWED_PROTOCOLS = new Set(['https:', 'http:', 'mailto:', 'tel:']);

/**
 * Aceita apenas URLs absolutas com protocolos seguros. Bloqueia `javascript:`, `data:`,
 * `vbscript:` e similares, inclusive com espaços ou caracteres de controle embutidos.
 */
export function safeUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  // eslint-disable-next-line no-control-regex
  const cleaned = raw.trim().replace(/[\u0000-\u001F\u007F\s]+/g, '');
  if (!cleaned) return undefined;
  try {
    const url = new URL(cleaned);
    return ALLOWED_PROTOCOLS.has(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function isExternalHttpUrl(href: string): boolean {
  return href.startsWith('http://') || href.startsWith('https://');
}
