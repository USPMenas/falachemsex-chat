import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { Preferences, ThemePreference } from '../types/chat';
import type { KeyValueStore } from '../services/storage/storageDriver';
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
} from '../services/storage/preferenceStorage';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribeDark(callback: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mql = window.matchMedia(DARK_QUERY);
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}

const systemPrefersDark = () =>
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(DARK_QUERY).matches;

export function resolveTheme(theme: ThemePreference, prefersDark: boolean): 'light' | 'dark' {
  return theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;
}

export interface PreferencesApi {
  preferences: Preferences;
  resolvedTheme: 'light' | 'dark';
  update: (patch: Partial<Preferences>) => void;
  toggleTheme: () => void;
  resetAccessibility: () => void;
}

/** Preferências persistidas + aplicação dos atributos no <html> (tema, fonte, contraste, idioma). */
export function usePreferences(store: KeyValueStore): PreferencesApi {
  const [preferences, setPreferences] = useState<Preferences>(() => loadPreferences(store));
  const prefersDark = useSyncExternalStore(subscribeDark, systemPrefersDark, () => false);
  const resolvedTheme = resolveTheme(preferences.theme, prefersDark);

  useEffect(() => {
    savePreferences(store, preferences);
  }, [store, preferences]);

  useEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = resolvedTheme;
    html.dataset.font = String(preferences.fontScale);
    html.dataset.contrast = preferences.highContrast ? 'high' : 'normal';
    // Leitores de tela escolhem a voz (e a pronúncia) por este atributo.
    html.lang = preferences.language;
    html.style.colorScheme = resolvedTheme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', resolvedTheme === 'dark' ? '#060040' : '#07004D');
  }, [resolvedTheme, preferences.fontScale, preferences.highContrast, preferences.language]);

  const update = useCallback((patch: Partial<Preferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleTheme = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      theme: resolveTheme(prev.theme, systemPrefersDark()) === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const resetAccessibility = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      fontScale: DEFAULT_PREFERENCES.fontScale,
      highContrast: DEFAULT_PREFERENCES.highContrast,
      theme: DEFAULT_PREFERENCES.theme,
    }));
  }, []);

  return { preferences, resolvedTheme, update, toggleTheme, resetAccessibility };
}
