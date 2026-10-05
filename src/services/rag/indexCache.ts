import type { IndexedChunk } from './vectorIndex';

/**
 * Cache do índice vetorial no IndexedDB, para não recalcular embeddings a cada recarga.
 * A chave é um hash do conteúdo + modelo: mudou um documento, o índice é refeito.
 */
const DB = 'falachemsex-rag';
const STORE = 'indexes';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function hashKey(parts: string[]): Promise<string> {
  const bytes = new TextEncoder().encode(parts.join('\u0000'));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function readCachedIndex(key: string): Promise<IndexedChunk[] | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const request = db.transaction(STORE).objectStore(STORE).get(key);
      request.onsuccess = () => resolve((request.result as IndexedChunk[] | undefined) ?? null);
      request.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function writeCachedIndex(key: string, index: IndexedChunk[]): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    store.clear(); // mantém só a versão mais recente
    store.put(index, key);
  } catch {
    // Sem cache: o índice é recalculado na próxima recarga.
  }
}
