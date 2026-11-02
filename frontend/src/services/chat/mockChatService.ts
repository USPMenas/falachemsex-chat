/* MOCK: serviço simulado usado enquanto o backend RAG não existe. Nada sai do navegador. */
import {
  MOCK_ERROR_TRIGGER,
  MOCK_KB,
  MOCK_REVIEWED_AT,
  URGENT_PREFIX_BLOCKS,
  type MockTopic,
} from '../../data/mockResponses';
import type { ChatRequest, ChatResponse, ChatService, SendOptions } from '../../types/api';
import type { SafetyLevel } from '../../types/chat';
import { createId } from '../../utils/id';
import { normalizeText } from '../../utils/text';
import { detectUrgency } from '../safety/urgencyDetection';
import { blocksToMarkdown } from './blocks';
import { ChatServiceError } from './errors';

export function detectMockTopic(message: string): MockTopic {
  const t = normalizeText(message);
  if (/\bghb\b|\bgbl\b|\bg\b.*alcool|alcool.*\bg\b/.test(t)) return 'ghb';
  if (
    /encaminhamento imediato|sinais de alarme|sinais de alerta|quando (encaminhar|procurar)/.test(t)
  )
    return 'encaminhamento';
  if (/overdose|intoxica|desmai|inconscien|sinais|nao (esta |ta )?(acord|respir|respond)/.test(t))
    return 'overdose';
  if (/\bists?\b|prep|\bpep\b|hiv|preven|camisinha|preservativo|sifilis/.test(t)) return 'ist';
  if (/acolh|relata|policonsumo|encaminh|avaliar|avaliacao|abordagem|apoiar|investigar/.test(t))
    return 'acolhimento';
  if (/combina|mistur|interac|junto/.test(t)) return 'combinacoes';
  if (/reduz|reducao|sessao|cuidados|seguranca/.test(t)) return 'reducao';
  return 'geral';
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new ChatServiceError('aborted'));
    const id = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(id);
        reject(new ChatServiceError('aborted'));
      },
      { once: true },
    );
  });
}

export interface MockChatServiceOptions {
  /** Latência simulada em ms. Padrão: entre 900 e 1500 ms, como no protótipo. */
  latency?: () => number;
}

export class MockChatService implements ChatService {
  readonly mode = 'mock' as const;
  private readonly latency: () => number;

  constructor(options: MockChatServiceOptions = {}) {
    this.latency = options.latency ?? (() => 900 + Math.random() * 600);
  }

  async sendMessage(request: ChatRequest, options: SendOptions = {}): Promise<ChatResponse> {
    await wait(this.latency(), options.signal);
    if (MOCK_ERROR_TRIGGER.test(request.message)) throw new ChatServiceError('server');

    const urgency = detectUrgency(request.message);
    let topic = detectMockTopic(request.message);
    if (urgency.urgent && urgency.category === 'medical' && topic === 'geral') topic = 'overdose';
    if (urgency.urgent && urgency.category === 'emotional' && topic === 'geral')
      topic = 'acolhimento';

    const entry = MOCK_KB[topic][request.profile];
    const blocks = urgency.urgent
      ? [URGENT_PREFIX_BLOCKS[urgency.category!], ...entry.blocks]
      : entry.blocks;
    const safetyLevel: SafetyLevel = urgency.urgent ? 'urgent' : entry.safetyLevel;

    return {
      messageId: createId('msg'),
      content: blocksToMarkdown(blocks),
      blocks,
      citations: entry.sources.map((source) => ({ ...source, illustrative: true })),
      safetyLevel,
      reviewedAt: MOCK_REVIEWED_AT,
    };
  }
}
