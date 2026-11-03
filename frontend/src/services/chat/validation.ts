import type { ChatResponse } from '../../types/api';
import type { Citation, ContentBlock, ContentLink, LinkTone, SafetyLevel } from '../../types/chat';
import { safeUrl } from '../../utils/url';
import { parseDebug } from './debug';
import { ChatServiceError } from './errors';

const SAFETY_LEVELS: SafetyLevel[] = ['normal', 'attention', 'urgent'];
const ALERT_LEVELS = ['info', 'attention', 'urgent'] as const;
const TONES: LinkTone[] = ['sky', 'lilac', 'sun', 'rose'];
const MAX_CONTENT = 20000;

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined);
const strArray = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : [];

function parseCitation(raw: unknown): Citation | null {
  if (!isObject(raw)) return null;
  const id = str(raw.id);
  const title = str(raw.title);
  if (!id || !title) return null;
  const citation: Citation = { id, title };
  const authors = strArray(raw.authors);
  if (authors.length) citation.authors = authors;
  if (typeof raw.year === 'number' && Number.isInteger(raw.year)) citation.year = raw.year;
  const publisher = str(raw.publisher);
  if (publisher) citation.publisher = publisher;
  const url = safeUrl(raw.url);
  if (url && /^https?:/.test(url)) citation.url = url;
  const documentId = str(raw.documentId);
  if (documentId) citation.documentId = documentId;
  const chunkId = str(raw.chunkId);
  if (chunkId) citation.chunkId = chunkId;
  const excerpt = str(raw.excerpt);
  if (excerpt) citation.excerpt = excerpt.slice(0, MAX_CONTENT);
  return citation;
}

function parseLink(raw: unknown): ContentLink | null {
  if (!isObject(raw)) return null;
  const label = str(raw.label);
  const href = safeUrl(raw.href);
  if (!label || !href) return null;
  const tone = TONES.find((t) => t === raw.tone);
  return tone ? { label, href, tone } : { label, href };
}

/** Blocos inválidos são descartados individualmente; o `content` continua como alternativa. */
export function parseBlock(raw: unknown): ContentBlock | null {
  if (!isObject(raw)) return null;
  const text = str(raw.text);
  const title = str(raw.title);
  switch (raw.type) {
    case 'summary':
    case 'paragraph':
    case 'heading':
      return text ? { type: raw.type, text } : null;
    case 'list':
    case 'steps': {
      const items = strArray(raw.items);
      return items.length ? { type: raw.type, items } : null;
    }
    case 'alert': {
      const level = ALERT_LEVELS.find((l) => l === raw.level);
      if (!title || !level) return null;
      const items = strArray(raw.items);
      return {
        type: 'alert',
        level,
        title,
        ...(text ? { text } : {}),
        ...(items.length ? { items } : {}),
      };
    }
    case 'details': {
      const items = strArray(raw.items);
      return title && items.length ? { type: 'details', title, items } : null;
    }
    case 'links': {
      const items = Array.isArray(raw.items)
        ? raw.items.map(parseLink).filter((x): x is ContentLink => x !== null)
        : [];
      return items.length ? { type: 'links', items } : null;
    }
    default:
      return null;
  }
}

/** Valida a resposta da API. Lança `invalid-response` se o contrato mínimo não for atendido. */
export function parseChatResponse(raw: unknown): ChatResponse {
  if (!isObject(raw)) throw new ChatServiceError('invalid-response');
  const messageId = str(raw.messageId);
  const content = typeof raw.content === 'string' ? raw.content : undefined;
  const safetyLevel = SAFETY_LEVELS.find((l) => l === raw.safetyLevel);
  if (!messageId || content === undefined || !safetyLevel) {
    throw new ChatServiceError('invalid-response');
  }
  const blocks = Array.isArray(raw.blocks)
    ? raw.blocks.map(parseBlock).filter((b): b is ContentBlock => b !== null)
    : [];
  if (!content.trim() && !blocks.length) throw new ChatServiceError('invalid-response');

  const citations = Array.isArray(raw.citations)
    ? raw.citations.map(parseCitation).filter((c): c is Citation => c !== null)
    : [];
  const reviewedAt = str(raw.reviewedAt);
  const debug = parseDebug(raw.debug);

  return {
    messageId,
    content: content.slice(0, MAX_CONTENT),
    citations,
    safetyLevel,
    ...(reviewedAt ? { reviewedAt } : {}),
    ...(blocks.length ? { blocks } : {}),
    ...(debug ? { debug } : {}),
  };
}
