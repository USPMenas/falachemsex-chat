/** Formatação de tempos e tokens do rastro do pipeline. Os rótulos ficam em src/i18n/pipeline.*. */

export const ms = (v?: number) =>
  v === undefined ? '—' : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`;

export const tokens = ([i, o]: [number, number], locale = 'pt-BR', word = 'tokens') =>
  `${i.toLocaleString(locale)} → ${o.toLocaleString(locale)} ${word}`;

/** O rótulo de um valor do rastro, ou o próprio valor (códigos novos aparecem como vieram). */
export const label = (labels: Record<string, string>, value: string) => labels[value] ?? value;
