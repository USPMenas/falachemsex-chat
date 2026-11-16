import { createContext, useContext } from 'react';
import { en } from './en';
import { es } from './es';
import { pt, type Messages } from './pt';
import { DEFAULT_LANGUAGE, type Language } from './languages';

export type { Messages } from './pt';
export * from './languages';

const MESSAGES: Record<Language, Messages> = { 'pt-BR': pt, en, es };

export function messagesFor(language: Language): Messages {
  return MESSAGES[language];
}

/** Os textos do idioma escolhido. Fora de um provider (testes de componentes isolados): pt-BR. */
export const I18nContext = createContext<Messages>(MESSAGES[DEFAULT_LANGUAGE]);

export const useT = () => useContext(I18nContext);
