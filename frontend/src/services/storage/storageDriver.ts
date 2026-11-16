/**
 * Abstração mínima de armazenamento chave-valor. Hoje: localStorage, com fallback em memória
 * quando o navegador bloqueia o acesso (modo privado restrito, cookies desativados etc.).
 * Para migrar para IndexedDB, basta outra implementação desta interface nas camadas acima.
 */
export type WriteResult = { ok: true } | { ok: false; reason: 'quota' | 'unavailable' };

export interface KeyValueStore {
  /** Falso quando os dados não sobrevivem a um recarregamento (fallback em memória). */
  readonly persistent: boolean;
  getItem(key: string): string | null;
  setItem(key: string, value: string): WriteResult;
  removeItem(key: string): void;
}

function isQuotaError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error.code === 22)
  );
}

export function createMemoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    persistent: false,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
      return { ok: true };
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

export function createLocalStore(): KeyValueStore {
  return createWebStore(() => window.localStorage);
}

/** sessionStorage: sobrevive ao recarregamento, mas some quando a aba fecha. */
export function createSessionStore(): KeyValueStore {
  return createWebStore(() => window.sessionStorage);
}

function createWebStore(getStorage: () => Storage): KeyValueStore {
  let storage: Storage;
  try {
    storage = getStorage();
    const probe = 'falachemsex:probe';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
  } catch {
    return createMemoryStore();
  }
  return {
    persistent: true,
    getItem: (key) => {
      try {
        return storage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem: (key, value) => {
      try {
        storage.setItem(key, value);
        return { ok: true };
      } catch (error) {
        return { ok: false, reason: isQuotaError(error) ? 'quota' : 'unavailable' };
      }
    },
    removeItem: (key) => {
      try {
        storage.removeItem(key);
      } catch {
        // Ignorado: nada a fazer se o armazenamento ficou indisponível.
      }
    },
  };
}

/** Lê JSON sem lançar exceções. JSON inválido é tratado como ausente. */
export function readJson(store: KeyValueStore, key: string): unknown {
  const raw = store.getItem(key);
  if (raw == null) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

export function writeJson(store: KeyValueStore, key: string, value: unknown): WriteResult {
  return store.setItem(key, JSON.stringify(value));
}

export const STORAGE_KEYS = {
  conversations: 'falachemsex:v1:conversations',
  preferences: 'falachemsex:v1:preferences',
  privacyAck: 'falachemsex:v1:privacy-ack',
  /** Versão da nota de esclarecimento que a pessoa já leu (ver data/disclaimer.ts). */
  disclaimerAck: 'falachemsex:v1:disclaimer-ack',
  /** No sessionStorage: os rastros do pipeline (modo dev), por id de mensagem. */
  debugTraces: 'falachemsex:v1:debug-traces',
} as const;

/** Chaves usadas pelo protótipo (.dc.html). Migradas uma vez e depois removidas. */
export const LEGACY_KEYS = {
  conversations: 'fcx.conversations',
  profile: 'fcx.profile',
  theme: 'fcx.theme',
  font: 'fcx.fontScale',
  contrast: 'fcx.contrast',
  privacyAck: 'fcx.privacyAck',
} as const;
