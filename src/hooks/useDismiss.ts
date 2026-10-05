import { useEffect, useRef, type RefObject } from 'react';

/** Fecha popovers/menus ao clicar fora ou pressionar Escape. */
export function useDismiss(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onDismiss: (reason: 'outside' | 'escape') => void,
) {
  const callback = useRef(onDismiss);
  useEffect(() => {
    callback.current = onDismiss;
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent | MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) callback.current('outside');
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        callback.current('escape');
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    const node = ref.current;
    node?.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      node?.removeEventListener('keydown', onKeyDown);
    };
  }, [open, ref]);
}
