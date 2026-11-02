/**
 * Content Security Policy aplicada ao build de produção (via <meta>).
 * Em produção, prefira enviar a mesma política como cabeçalho HTTP, que também
 * permite `frame-ancestors` (ignorado em <meta>). Ver ../docs/SEGURANCA.md.
 */
export function buildCsp(apiBaseUrl?: string): string {
  const connect = ["'self'"];
  if (apiBaseUrl) {
    try {
      connect.push(new URL(apiBaseUrl).origin);
    } catch {
      // URL inválida: mantém apenas 'self'; o ApiChatService também recusará a URL.
    }
  }
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    `connect-src ${connect.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
