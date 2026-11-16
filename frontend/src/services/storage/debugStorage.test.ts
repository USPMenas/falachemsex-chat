import { attachDebugTraces, loadDebugTraces, saveDebugTraces } from './debugStorage';
import { STORAGE_KEYS, createMemoryStore, type KeyValueStore } from './storageDriver';
import { parseDebug } from '../chat/debug';
import answerTrace from '../../test/fixtures/debug-answer.json';
import type { Conversation, Message } from '../../types/chat';

const debug = parseDebug(answerTrace)!;

const msg = (id: string, createdAt: string, withDebug = true): Message => ({
  id,
  role: 'assistant',
  content: 'x',
  createdAt,
  ...(withDebug ? { debug } : {}),
});

const conv = (...messages: Message[]): Conversation => ({
  id: 'c1',
  title: 't',
  createdAt: '2026-11-16T00:00:00Z',
  updatedAt: '2026-11-16T00:00:00Z',
  messages,
});

describe('debugStorage', () => {
  it('grava e devolve os rastros nas mensagens certas', () => {
    const store = createMemoryStore();
    saveDebugTraces(store, [
      conv(msg('a', '2026-11-16T01:00:00Z'), msg('b', '2026-11-16T02:00:00Z', false)),
    ]);
    const traces = loadDebugTraces(store);
    expect(Object.keys(traces)).toEqual(['a']);
    const [c] = attachDebugTraces([conv(msg('a', '1', false), msg('b', '2', false))], traces);
    expect(c!.messages[0]!.debug?.path).toBe(debug.path);
    expect(c!.messages[1]!.debug).toBeUndefined();
  });

  it('descarta dados que não são rastros', () => {
    const store = createMemoryStore();
    store.setItem(STORAGE_KEYS.debugTraces, JSON.stringify({ a: { path: 1 }, b: 'x' }));
    expect(loadDebugTraces(store)).toEqual({});
    store.setItem(STORAGE_KEYS.debugTraces, '{not json');
    expect(loadDebugTraces(store)).toEqual({});
  });

  it('sem espaço, guarda só os mais recentes', () => {
    const inner = createMemoryStore();
    // Cabe no máximo um rastro.
    const limit = JSON.stringify({ x: debug }).length + 10;
    const store: KeyValueStore = {
      ...inner,
      setItem: (k, v) => (v.length > limit ? { ok: false, reason: 'quota' } : inner.setItem(k, v)),
    };
    saveDebugTraces(store, [
      conv(msg('old', '2026-11-16T01:00:00Z'), msg('new', '2026-11-16T03:00:00Z')),
    ]);
    expect(Object.keys(loadDebugTraces(store))).toEqual(['new']);
  });
});
