import { useId, useRef, type KeyboardEvent } from 'react';
import type { UserProfile } from '../../types/chat';
import { PROFILE_OPTIONS } from '../../data/profiles';
import { useT } from '../../i18n';
import styles from './ProfileSelector.module.css';

interface ProfileSelectorProps {
  value: UserProfile;
  onChange: (profile: UserProfile) => void;
}

/** Radiogroup no padrão WAI-ARIA: Tab entra no item marcado; setas, Home e End mudam a seleção. */
export function ProfileSelector({ value, onChange }: ProfileSelectorProps) {
  const t = useT().profile;
  const headingId = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const move = (index: number) => {
    const count = PROFILE_OPTIONS.length;
    const next = PROFILE_OPTIONS[(index + count) % count]!;
    onChange(next.value);
    refs.current[(index + count) % count]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        move(index + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        move(index - 1);
        break;
      case 'Home':
        event.preventDefault();
        move(0);
        break;
      case 'End':
        event.preventDefault();
        move(PROFILE_OPTIONS.length - 1);
        break;
    }
  };

  return (
    <div className={styles.wrap}>
      <h2 id={headingId} className={styles.question}>
        {t.question}
      </h2>
      <div role="radiogroup" aria-labelledby={headingId} className={styles.group}>
        {PROFILE_OPTIONS.map((option, index) => {
          const checked = option.value === value;
          return (
            <button
              key={option.value}
              ref={(el) => {
                refs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-describedby={`${headingId}-${option.value}`}
              title={t.options[option.value].description}
              tabIndex={checked ? 0 : -1}
              className={`${styles.option} ${checked ? styles.checked : ''}`}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <span aria-hidden="true" className={styles.radio}>
                {checked && <span className={styles.radioDot} />}
              </span>
              {t.options[option.value].label}
            </button>
          );
        })}
      </div>
      {/* Descrições: lidas por leitores de tela e exibidas como dica ao passar o mouse.
          O texto completo também está no botão de ajuda (?). */}
      {PROFILE_OPTIONS.map((option) => (
        <span key={option.value} id={`${headingId}-${option.value}`} className="visually-hidden">
          {t.options[option.value].description}
        </span>
      ))}
    </div>
  );
}
