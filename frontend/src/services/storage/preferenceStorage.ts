import { DEFAULT_LANGUAGE, parseLanguage } from '../../i18n/languages';
import type { Preferences, ThemePreference, UserProfile } from '../../types/chat';
import {
  LEGACY_KEYS,
  STORAGE_KEYS,
  readJson,
  writeJson,
  type KeyValueStore,
  type WriteResult,
} from './storageDriver';

export const DEFAULT_PREFERENCES: Preferences = {
  profile: 'user',
  language: DEFAULT_LANGUAGE,
  theme: 'system',
  fontScale: 0,
  highContrast: false,
};

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function parseProfile(v: unknown): UserProfile | undefined {
  if (v === 'user' || v === 'health-professional') return v;
  if (v === 'pro') return 'health-professional'; // valor do protótipo
  return undefined;
}

function parseTheme(v: unknown): ThemePreference | undefined {
  return v === 'system' || v === 'light' || v === 'dark' ? v : undefined;
}

function parseFont(v: unknown): Preferences['fontScale'] | undefined {
  return v === 0 || v === 1 || v === 2 || v === 3 ? v : undefined;
}

export function loadPreferences(store: KeyValueStore): Preferences {
  const raw = readJson(store, STORAGE_KEYS.preferences);
  if (isObject(raw)) {
    return {
      profile: parseProfile(raw.profile) ?? DEFAULT_PREFERENCES.profile,
      language: parseLanguage(raw.language) ?? DEFAULT_PREFERENCES.language,
      theme: parseTheme(raw.theme) ?? DEFAULT_PREFERENCES.theme,
      fontScale: parseFont(raw.fontScale) ?? DEFAULT_PREFERENCES.fontScale,
      highContrast: typeof raw.highContrast === 'boolean' ? raw.highContrast : false,
    };
  }
  // Migração única das chaves do protótipo.
  const legacy: Preferences = {
    profile: parseProfile(readJson(store, LEGACY_KEYS.profile)) ?? DEFAULT_PREFERENCES.profile,
    language: DEFAULT_PREFERENCES.language,
    theme: parseTheme(readJson(store, LEGACY_KEYS.theme)) ?? DEFAULT_PREFERENCES.theme,
    fontScale: parseFont(readJson(store, LEGACY_KEYS.font)) ?? DEFAULT_PREFERENCES.fontScale,
    highContrast: readJson(store, LEGACY_KEYS.contrast) === true,
  };
  const hadLegacy = [
    LEGACY_KEYS.profile,
    LEGACY_KEYS.theme,
    LEGACY_KEYS.font,
    LEGACY_KEYS.contrast,
  ].some((key) => store.getItem(key) !== null);
  if (hadLegacy && savePreferences(store, legacy).ok) {
    [LEGACY_KEYS.profile, LEGACY_KEYS.theme, LEGACY_KEYS.font, LEGACY_KEYS.contrast].forEach(
      (key) => store.removeItem(key),
    );
  }
  return legacy;
}

export function savePreferences(store: KeyValueStore, prefs: Preferences): WriteResult {
  return writeJson(store, STORAGE_KEYS.preferences, prefs);
}

export function loadPrivacyAck(store: KeyValueStore): boolean {
  const raw = readJson(store, STORAGE_KEYS.privacyAck);
  if (isObject(raw) && typeof raw.acknowledgedAt === 'string') return true;
  if (readJson(store, LEGACY_KEYS.privacyAck) === true) {
    savePrivacyAck(store);
    store.removeItem(LEGACY_KEYS.privacyAck);
    return true;
  }
  return false;
}

export function savePrivacyAck(store: KeyValueStore, now = new Date().toISOString()): WriteResult {
  return writeJson(store, STORAGE_KEYS.privacyAck, { acknowledgedAt: now });
}

/** Verdadeiro se a pessoa já fechou a nota de esclarecimento nesta versão do texto. */
export function loadDisclaimerAck(store: KeyValueStore, version: string): boolean {
  const raw = readJson(store, STORAGE_KEYS.disclaimerAck);
  return isObject(raw) && raw.version === version;
}

export function saveDisclaimerAck(
  store: KeyValueStore,
  version: string,
  now = new Date().toISOString(),
): WriteResult {
  return writeJson(store, STORAGE_KEYS.disclaimerAck, { version, acknowledgedAt: now });
}
