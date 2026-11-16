import { useEffect, useRef, type ReactNode } from 'react';
import { useUi } from '../../app/providers/contexts';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { DRAWER_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { DRAWER_ID } from '../../app/ids';
import { useT } from '../../i18n';
import styles from './MobileDrawer.module.css';

/**
 * No desktop, apenas posiciona a barra lateral. Abaixo de 900 px, transforma-a em drawer
 * modal: fundo escurecido, focus trap, Escape fecha e o foco volta ao botão de menu.
 */
export function MobileDrawer({ children }: { children: ReactNode }) {
  const { drawerOpen, setDrawerOpen } = useUi();
  const t = useT();
  const isMobile = useMediaQuery(DRAWER_QUERY);
  const ref = useRef<HTMLDivElement>(null);
  const modal = isMobile && drawerOpen;

  useFocusTrap(ref, modal, { onEscape: () => setDrawerOpen(false) });

  useEffect(() => {
    if (!isMobile && drawerOpen) setDrawerOpen(false);
  }, [isMobile, drawerOpen, setDrawerOpen]);

  return (
    <>
      {modal && (
        <div className={styles.scrim} aria-hidden="true" onClick={() => setDrawerOpen(false)} />
      )}
      <div
        ref={ref}
        id={DRAWER_ID}
        className={`${styles.drawer} ${isMobile ? styles.mobile : ''} ${modal ? styles.open : ''}`}
        {...(modal ? { role: 'dialog', 'aria-modal': true, 'aria-label': t.shell.drawer } : {})}
        inert={isMobile && !drawerOpen ? true : undefined}
        data-chrome
      >
        {children}
      </div>
    </>
  );
}
