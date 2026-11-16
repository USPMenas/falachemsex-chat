import { BookOpen, HelpCircle, Menu, Moon, Phone, Sun } from 'lucide-react';
import { usePreferencesContext, useUi } from '../../app/providers/contexts';
import { DRAWER_ID } from '../../app/ids';
import { AccessibilityMenu } from '../accessibility/AccessibilityMenu';
import { LanguageMenu } from '../accessibility/LanguageMenu';
import { useT } from '../../i18n';
import styles from './Header.module.css';

export function Header() {
  const ui = useUi();
  const t = useT();
  const { resolvedTheme, toggleTheme } = usePreferencesContext();
  const dark = resolvedTheme === 'dark';

  return (
    <header className={styles.header} data-chrome>
      <button
        type="button"
        className={`${styles.iconButton} ${styles.menuButton}`}
        onClick={() => ui.setDrawerOpen(true)}
        aria-label={t.header.openConversations}
        aria-expanded={ui.drawerOpen}
        aria-controls={DRAWER_ID}
      >
        <Menu aria-hidden="true" size={22} />
      </button>

      <div className={styles.titleGroup}>
        <span className={styles.title}>
          FalaChemsex <span className={styles.titleAccent}>Chat</span>
        </span>
        <span className={styles.badge}>
          <BookOpen aria-hidden="true" size={13} strokeWidth={2.4} />
          {t.header.badge}
        </span>
      </div>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.urgent}
          onClick={ui.openEmergency}
          aria-haspopup="dialog"
          aria-label={t.header.urgent}
        >
          <Phone aria-hidden="true" size={18} strokeWidth={2.2} />
          <span className={styles.urgentLong}>{t.header.urgent}</span>
          <span className={styles.urgentShort}>{t.header.urgentShort}</span>
        </button>
        <button
          type="button"
          className={`${styles.iconButton} ${styles.bordered}`}
          onClick={ui.openHelp}
          aria-haspopup="dialog"
          aria-label={t.header.help}
          title={t.header.helpTitle}
        >
          <HelpCircle aria-hidden="true" size={20} />
        </button>
        <LanguageMenu />
        <AccessibilityMenu />
        <button
          type="button"
          className={`${styles.iconButton} ${styles.bordered} ${styles.themeButton}`}
          onClick={toggleTheme}
          aria-label={dark ? t.header.lightTheme : t.header.darkTheme}
        >
          {dark ? <Sun aria-hidden="true" size={19} /> : <Moon aria-hidden="true" size={19} />}
        </button>
      </div>
    </header>
  );
}
