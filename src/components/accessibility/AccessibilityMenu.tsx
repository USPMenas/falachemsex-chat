import { useId, useRef, useState } from 'react';
import { usePreferencesContext } from '../../app/providers/contexts';
import { useDismiss } from '../../hooks/useDismiss';
import type { Preferences, ThemePreference } from '../../types/chat';
import styles from './AccessibilityMenu.module.css';

const FONT_LABELS = ['100%', '112%', '125%', '137%'] as const;
const THEMES: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
];

/** Painel "Aa": tamanho do texto, tema e alto contraste. Não-modal; fecha com Escape ou clique fora. */
export function AccessibilityMenu() {
  const { preferences, update, resetAccessibility } = usePreferencesContext();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const fontLabelId = useId();
  const themeLabelId = useId();

  useDismiss(wrapRef, open, (reason) => {
    setOpen(false);
    if (reason === 'escape') buttonRef.current?.focus();
  });

  const setFont = (value: number) =>
    update({ fontScale: Math.max(0, Math.min(3, value)) as Preferences['fontScale'] });

  return (
    <div ref={wrapRef} className={styles.wrap}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.trigger}
        aria-label="Acessibilidade: tamanho do texto, tema e contraste"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        Aa
      </button>
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Opções de acessibilidade"
          className={styles.panel}
        >
          <div className={styles.section}>
            <span id={fontLabelId} className={styles.label}>
              Tamanho do texto
            </span>
            <div role="group" aria-labelledby={fontLabelId} className={styles.stepper}>
              <button
                type="button"
                className={styles.stepButton}
                onClick={() => setFont(preferences.fontScale - 1)}
                disabled={preferences.fontScale === 0}
                aria-label="Diminuir texto"
              >
                A−
              </button>
              <span className={styles.value} aria-live="polite">
                {FONT_LABELS[preferences.fontScale]}
              </span>
              <button
                type="button"
                className={`${styles.stepButton} ${styles.stepUp}`}
                onClick={() => setFont(preferences.fontScale + 1)}
                disabled={preferences.fontScale === 3}
                aria-label="Aumentar texto"
              >
                A+
              </button>
            </div>
          </div>

          <fieldset className={styles.section}>
            <legend id={themeLabelId} className={styles.label}>
              Tema
            </legend>
            <div className={styles.segmented}>
              {THEMES.map((theme) => (
                <label key={theme.value} className={styles.segment}>
                  <input
                    type="radio"
                    name={`${panelId}-theme`}
                    value={theme.value}
                    checked={preferences.theme === theme.value}
                    onChange={() => update({ theme: theme.value })}
                  />
                  <span>{theme.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <button
            type="button"
            role="switch"
            aria-checked={preferences.highContrast}
            className={styles.switchRow}
            onClick={() => update({ highContrast: !preferences.highContrast })}
          >
            Alto contraste
            <span aria-hidden="true" className={styles.track}>
              <span className={styles.knob} />
            </span>
          </button>

          <button type="button" className={styles.reset} onClick={resetAccessibility}>
            Restaurar padrão
          </button>
        </div>
      )}
    </div>
  );
}
