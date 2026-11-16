import type { Conversation, PipelineDebug } from '../../types/chat';
import { STORAGE_KEYS, readJson, writeJson, type KeyValueStore } from './storageDriver';

/**
 * Rastros do pipeline (painel "Ver etapas", só com o backend em modo dev), guardados no
 * sessionStorage: sobrevivem ao recarregamento da página, mas somem quando a aba fecha. Ficam
 * fora do histórico (localStorage) porque são grandes (prompt, trechos, respostas do juiz) e
 * internos: o histórico guarda só a conversa.
 */

type Traces = Record<string, PipelineDebug>;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Confere a forma mínima que os componentes leem; um rastro estranho é descartado. */
function isTrace(v: unknown): v is PipelineDebug {
  return (
    isObject(v) &&
    typeof v.path === 'string' &&
    typeof v.reason === 'string' &&
    isObject(v.stagesMs) &&
    Array.isArray(v.generation) &&
    Array.isArray(v.check) &&
    Array.isArray(v.usage)
  );
}

export function loadDebugTraces(store: KeyValueStore): Traces {
  const raw = readJson(store, STORAGE_KEYS.debugTraces);
  if (!isObject(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => isTrace(v))) as Traces;
}

/** Devolve as conversas com os rastros guardados de volta nas mensagens. */
export function attachDebugTraces(conversations: Conversation[], traces: Traces): Conversation[] {
  if (!Object.keys(traces).length) return conversations;
  return conversations.map((c) =>
    c.messages.some((m) => traces[m.id])
      ? {
          ...c,
          messages: c.messages.map((m) => (traces[m.id] ? { ...m, debug: traces[m.id] } : m)),
        }
      : c,
  );
}

/** Os ids das mensagens com rastro, para saber se é preciso gravar de novo. */
export function debugSignature(conversations: Conversation[]): string {
  return conversations
    .flatMap((c) => c.messages.filter((m) => m.debug).map((m) => m.id))
    .sort()
    .join(',');
}

/**
 * Grava os rastros das mensagens que ainda existem (conversas apagadas levam os seus junto).
 * Se não couber, guarda só os mais recentes: o rastro é uma ajuda, nunca impede a conversa.
 */
export function saveDebugTraces(store: KeyValueStore, conversations: Conversation[]): void {
  const entries = conversations
    .flatMap((c) => c.messages)
    .filter((m): m is typeof m & { debug: PipelineDebug } => !!m.debug)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((m) => [m.id, m.debug] as const);
  if (!entries.length) {
    store.removeItem(STORAGE_KEYS.debugTraces);
    return;
  }
  for (let n = entries.length; n > 0; n = Math.floor(n / 2)) {
    if (writeJson(store, STORAGE_KEYS.debugTraces, Object.fromEntries(entries.slice(0, n))).ok) {
      return;
    }
  }
  store.removeItem(STORAGE_KEYS.debugTraces);
}
