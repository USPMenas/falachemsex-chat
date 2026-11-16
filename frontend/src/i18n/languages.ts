/**
 * Idiomas da interface. O idioma é sempre escolhido pela pessoa (nunca detectado pelo texto) e
 * vai em cada pedido ao backend, que responde nele: botões, avisos, respostas fixas e a resposta
 * do modelo seguem a mesma escolha.
 */
export type Language = 'pt-BR' | 'en' | 'es';

export const DEFAULT_LANGUAGE: Language = 'pt-BR';

/** Cada idioma com o nome escrito nele mesmo: quem não lê português precisa achar o seu. */
export const LANGUAGE_OPTIONS: Array<{ value: Language; label: string; short: string }> = [
  { value: 'pt-BR', label: 'Português (Brasil)', short: 'PT' },
  { value: 'en', label: 'English', short: 'EN' },
  { value: 'es', label: 'Español', short: 'ES' },
];

export function parseLanguage(value: unknown): Language | undefined {
  return LANGUAGE_OPTIONS.find((option) => option.value === value)?.value;
}
