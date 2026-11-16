import type {
  Citation,
  ContentBlock,
  Conversation,
  Message,
  MessageStatus,
  SafetyLevel,
  UserProfile,
} from '../../types/chat';
import { createId } from '../../utils/id';
import { parseBlock } from '../chat/validation';
import { blocksToMarkdown } from '../chat/blocks';
import {
  LEGACY_KEYS,
  STORAGE_KEYS,
  readJson,
  writeJson,
  type KeyValueStore,
  type WriteResult,
} from './storageDriver';

export const CONVERSATIONS_SCHEMA_VERSION = 1;

export interface ConversationState {
  conversations: Conversation[];
  activeConversationId: string | null;
}

interface StoredEnvelope extends ConversationState {
  version: number;
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const STATUSES: MessageStatus[] = ['pending', 'streaming', 'complete', 'error', 'stopped'];
const SAFETY: SafetyLevel[] = ['normal', 'attention', 'urgent'];

function toIso(value: unknown, fallback: string): string {
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value).toISOString();
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) return value;
  return fallback;
}

function parseCitations(raw: unknown): Citation[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw.filter(
    (c): c is Citation => isObject(c) && typeof c.id === 'string' && typeof c.title === 'string',
  );
  return list.length ? list : undefined;
}

function parseMessage(raw: unknown, now: string): Message | null {
  if (!isObject(raw)) return null;
  const role = raw.role === 'user' || raw.role === 'assistant' ? raw.role : null;
  const id = str(raw.id);
  if (!role || !id || typeof raw.content !== 'string') return null;
  let status = STATUSES.find((s) => s === raw.status);
  // Uma resposta que estava sendo gerada quando a página foi fechada não vai mais terminar.
  if (status === 'pending' || status === 'streaming') status = 'stopped';
  const blocks = Array.isArray(raw.blocks)
    ? raw.blocks.map(parseBlock).filter((b): b is ContentBlock => b !== null)
    : undefined;
  const profile: UserProfile | undefined =
    raw.profile === 'user' || raw.profile === 'health-professional' ? raw.profile : undefined;
  const message: Message = { id, role, content: raw.content, createdAt: toIso(raw.createdAt, now) };
  if (profile) message.profile = profile;
  if (status) message.status = status;
  if (blocks?.length) message.blocks = blocks;
  const citations = parseCitations(raw.citations);
  if (citations) message.citations = citations;
  const safety = SAFETY.find((s) => s === raw.safetyLevel);
  if (safety) message.safetyLevel = safety;
  if (typeof raw.reviewedAt === 'string') message.reviewedAt = raw.reviewedAt;
  if (raw.feedback === 'up' || raw.feedback === 'down') message.feedback = raw.feedback;
  if (typeof raw.errorMessage === 'string') message.errorMessage = raw.errorMessage;
  return message;
}

function parseConversation(raw: unknown, now: string): Conversation | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || !Array.isArray(raw.messages)) return null;
  const messages = raw.messages
    .map((m) => parseMessage(m, now))
    .filter((m): m is Message => m !== null);
  const createdAt = toIso(raw.createdAt, now);
  return {
    id: raw.id,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title : 'Conversa sem título',
    createdAt,
    updatedAt: toIso(raw.updatedAt, createdAt),
    messages,
  };
}

/* ---------- Migração do protótipo (chaves fcx.*) ---------- */

const LEGACY_BLOCK: Record<string, (b: Json) => unknown> = {
  summary: (b) => ({ type: 'summary', text: b.text }),
  p: (b) => ({ type: 'paragraph', text: b.text }),
  h: (b) => ({ type: 'heading', text: b.text }),
  list: (b) => ({ type: 'list', items: b.items }),
  actions: (b) => ({ type: 'steps', items: b.items }),
  warn: (b) => ({ type: 'alert', level: 'attention', title: b.title, text: b.text }),
  danger: (b) => ({
    type: 'alert',
    level: 'urgent',
    title: b.title,
    text: b.text ?? undefined,
    items: b.items,
  }),
  details: (b) => ({ type: 'details', title: b.title, items: b.items }),
  links: (b) => ({ type: 'links', items: b.items }),
};

function migrateLegacyMessage(raw: unknown): unknown {
  if (!isObject(raw)) return null;
  if (raw.role === 'user') {
    return { id: raw.id, role: 'user', content: raw.text, createdAt: raw.at };
  }
  const blocks = Array.isArray(raw.blocks)
    ? raw.blocks
        .map((b) =>
          isObject(b) && typeof b.t === 'string' && LEGACY_BLOCK[b.t]
            ? parseBlock(LEGACY_BLOCK[b.t]!(b))
            : null,
        )
        .filter((b): b is ContentBlock => b !== null)
    : [];
  const citations = Array.isArray(raw.sources)
    ? raw.sources.filter(isObject).map((s, i) => ({
        id: `legacy-${i + 1}`,
        title: String(s.title ?? ''),
        publisher: typeof s.meta === 'string' ? s.meta : undefined,
        url: typeof s.href === 'string' ? s.href : undefined,
        illustrative: true,
      }))
    : [];
  return {
    id: raw.id,
    role: 'assistant',
    content: blocksToMarkdown(blocks),
    blocks,
    citations,
    profile: raw.profile === 'pro' ? 'health-professional' : 'user',
    createdAt: raw.at,
    status: raw.stopped ? 'stopped' : raw.pending ? 'stopped' : 'complete',
    reviewedAt: raw.reviewedAt,
    feedback: raw.feedback,
  };
}

function migrateLegacy(raw: unknown): unknown[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isObject).map((c) => ({
    id: c.id,
    title: c.title,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    messages: Array.isArray(c.messages) ? c.messages.map(migrateLegacyMessage) : [],
  }));
}

/* ---------- API pública ---------- */

export function sortByUpdated(conversations: Conversation[]): Conversation[] {
  return [...conversations].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function loadConversations(
  store: KeyValueStore,
  now = new Date().toISOString(),
): ConversationState {
  const empty: ConversationState = { conversations: [], activeConversationId: null };
  let raw = readJson(store, STORAGE_KEYS.conversations);
  let migrated = false;

  if (raw === undefined) {
    const legacy = readJson(store, LEGACY_KEYS.conversations);
    if (legacy === undefined) return empty;
    raw = { version: 0, activeConversationId: null, conversations: migrateLegacy(legacy) };
    migrated = true;
  }
  if (!isObject(raw) || !Array.isArray(raw.conversations)) return empty;
  // Versões futuras (maiores que a atual) não são interpretadas para não corromper dados.
  if (typeof raw.version === 'number' && raw.version > CONVERSATIONS_SCHEMA_VERSION) return empty;

  const seen = new Set<string>();
  const conversations = raw.conversations
    .map((c) => parseConversation(c, now))
    .filter((c): c is Conversation => c !== null && !seen.has(c.id) && Boolean(seen.add(c.id)));
  const activeId = typeof raw.activeConversationId === 'string' ? raw.activeConversationId : null;
  const state: ConversationState = {
    conversations: sortByUpdated(conversations),
    activeConversationId: activeId && seen.has(activeId) ? activeId : null,
  };

  if (migrated && saveConversations(store, state).ok) store.removeItem(LEGACY_KEYS.conversations);
  return state;
}

export function saveConversations(store: KeyValueStore, state: ConversationState): WriteResult {
  // The dev pipeline trace (`debug`) goes to sessionStorage instead (debugStorage.ts).
  const conversations = state.conversations.map((c) =>
    c.messages.some((m) => m.debug)
      ? { ...c, messages: c.messages.map(({ debug: _debug, ...m }) => m) }
      : c,
  );
  const envelope: StoredEnvelope = {
    version: CONVERSATIONS_SCHEMA_VERSION,
    ...state,
    conversations,
  };
  return writeJson(store, STORAGE_KEYS.conversations, envelope);
}

export function clearConversations(store: KeyValueStore): void {
  store.removeItem(STORAGE_KEYS.conversations);
  store.removeItem(LEGACY_KEYS.conversations);
}

export function newConversation(title: string, now = new Date().toISOString()): Conversation {
  return { id: createId('conv'), title, createdAt: now, updatedAt: now, messages: [] };
}
