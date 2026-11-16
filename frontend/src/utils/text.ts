/** Remove acentos e normaliza para comparação. */
export function normalizeText(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

const TITLE_MAX = 42;

/** Título automático a partir da primeira pergunta (mesma regra do protótipo). */
export function makeConversationTitle(text: string): string {
  let title = text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[?!.…]+$/, '');
  if (!title) return 'Nova conversa';
  if (title.length > TITLE_MAX) {
    const cut = title.slice(0, TITLE_MAX - 2).replace(/\s+\S*$/, '');
    title = (cut || title.slice(0, TITLE_MAX - 2)) + '…';
  }
  return title.charAt(0).toUpperCase() + title.slice(1);
}

export const RENAME_MAX = 60;

const monthFormats = new Map<string, Intl.DateTimeFormat>();

function monthFormat(locale: string): Intl.DateTimeFormat {
  let format = monthFormats.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
    monthFormats.set(locale, format);
  }
  return format;
}

/**
 * "2026-08-01" → "agosto de 2026" (pt-BR) ou "August 2026" (en). Textos que não são datas ISO
 * são devolvidos sem alteração.
 */
export function formatReviewDate(iso: string, locale = 'pt-BR'): string {
  // O parser de Date é permissivo ("agosto de 2026" vira janeiro); só aceitamos ISO 8601.
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso;
  const date = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return Number.isNaN(date.getTime()) ? iso : monthFormat(locale).format(date);
}
