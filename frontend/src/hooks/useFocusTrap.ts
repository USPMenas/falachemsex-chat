import { useEffect, useRef, type RefObject } from 'react';
import { MESSAGE_INPUT_ID } from '../app/ids';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function getFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) =>
      !el.hasAttribute('inert') &&
      el.getAttribute('aria-hidden') !== 'true' &&
      !el.closest('[inert]'),
  );
}

export interface FocusTrapOptions {
  /** Seletor do elemento que recebe o foco inicial (padrão: primeiro focável). */
  initialFocus?: string;
  onEscape?: () => void;
  /** Devolve o foco ao elemento que estava focado antes da ativação. Padrão: true. */
  returnFocus?: boolean;
}

/**
 * Mantém o foco do teclado dentro de `ref` enquanto `active` for verdadeiro.
 * Ao desativar, devolve o foco ao elemento que abriu o diálogo/drawer.
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  options: FocusTrapOptions = {},
) {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  useEffect(() => {
    const container = ref.current;
    if (!active || !container) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const { initialFocus } = optionsRef.current;
    const target =
      (initialFocus && container.querySelector<HTMLElement>(initialFocus)) ||
      getFocusable(container)[0] ||
      container;
    target.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && optionsRef.current.onEscape) {
        event.stopPropagation();
        optionsRef.current.onEscape();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusable(container);
      if (!focusable.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const current = document.activeElement;
      if (event.shiftKey && (current === first || !container.contains(current))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (current === last || !container.contains(current))) {
        event.preventDefault();
        first.focus();
      }
    };
    container.addEventListener('keydown', onKeyDown);

    return () => {
      container.removeEventListener('keydown', onKeyDown);
      if (optionsRef.current.returnFocus === false) return;
      // Se o elemento de origem sumiu (ex.: conversa excluída), o foco vai para o campo de mensagem.
      const fallback = document.getElementById(MESSAGE_INPUT_ID);
      (previouslyFocused?.isConnected && previouslyFocused !== document.body
        ? previouslyFocused
        : fallback
      )?.focus();
    };
  }, [active, ref]);
}
