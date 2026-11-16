import { useId, useRef, useState } from 'react';
import { Check, Languages } from 'lucide-react';
import { usePreferencesContext, useUi } from '../../app/providers/contexts';
import { useDismiss } from '../../hooks/useDismiss';
import { LANGUAGE_OPTIONS, messagesFor, useT, type Language } from '../../i18n';
import styles from './AccessibilityMenu.module.css';

/**
 * Botão de idioma (sigla do idioma atual) e painel com os idiomas, cada um escrito nele mesmo.
 * Não-modal, como o menu Aa: fecha com Escape ou clique fora. A troca vale na hora para a
 * interface e para as próximas respostas.
 */
export function LanguageMenu() {
  const { preferences, update } = usePreferencesContext();
  const ui = useUi();
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const labelId = useId();
  const current =
    LANGUAGE_OPTIONS.find((o) => o.value === preferences.language) ?? LANGUAGE_OPTIONS[0]!;

  useDismiss(wrapRef, open, (reason) => {
    setOpen(false);
    if (reason === 'escape') buttonRef.current?.focus();
  });

  const choose = (language: Language) => {
    setOpen(false);
    buttonRef.current?.focus();
    if (language === preferences.language) return;
    update({ language });
    // Anunciado no idioma novo: é o que a pessoa escolheu entender.
    ui.announce(messagesFor(language).status.languageChanged);
  };

  return (
    <div ref={wrapRef} className={styles.wrap}>
      <button
        ref={buttonRef}
        type="button"
        className={`${styles.trigger} ${styles.languageTrigger}`}
        aria-label={t.language.trigger(current.label)}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <Languages aria-hidden="true" size={18} strokeWidth={2.2} />
        <span>{current.short}</span>
      </button>
      {open && (
        <div id={panelId} role="group" aria-labelledby={labelId} className={styles.panel}>
          <span id={labelId} className={styles.label}>
            {t.language.menuLabel}
          </span>
          <div className={styles.options}>
            {LANGUAGE_OPTIONS.map((option) => {
              const checked = option.value === preferences.language;
              return (
                <button
                  key={option.value}
                  type="button"
                  lang={option.value}
                  aria-pressed={checked}
                  className={styles.option}
                  onClick={() => choose(option.value)}
                >
                  {option.label}
                  {checked && <Check aria-hidden="true" size={17} strokeWidth={2.6} />}
                </button>
              );
            })}
          </div>
          <p className={styles.note}>{t.language.note}</p>
        </div>
      )}
    </div>
  );
}
