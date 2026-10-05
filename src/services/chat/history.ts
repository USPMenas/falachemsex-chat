import type { ChatRequest } from '../../types/api';
import type { Message } from '../../types/chat';

export interface HistoryLimits {
  /** Número máximo de mensagens anteriores enviadas. */
  maxMessages: number;
  /** Limite aproximado de caracteres do histórico inteiro. */
  maxChars: number;
}

export const DEFAULT_HISTORY_LIMITS: HistoryLimits = { maxMessages: 10, maxChars: 8000 };

/**
 * Monta o histórico enviado ao backend. Ponto único para, no futuro, resumir o contexto
 * (ex.: pedir ao backend um resumo das mensagens antigas) em vez de apenas truncar.
 * Inclui somente mensagens concluídas: respostas com erro, pendentes ou interrompidas ficam de fora.
 */
export function buildHistory(
  messages: Message[],
  limits: HistoryLimits = DEFAULT_HISTORY_LIMITS,
): ChatRequest['history'] {
  const usable = messages.filter(
    (m) =>
      m.content.trim() && (m.role === 'user' || m.status === undefined || m.status === 'complete'),
  );
  const recent = usable.slice(-limits.maxMessages);
  const result: ChatRequest['history'] = [];
  let total = 0;
  for (let i = recent.length - 1; i >= 0; i--) {
    const message = recent[i]!;
    total += message.content.length;
    if (total > limits.maxChars && result.length > 0) break;
    result.unshift({ role: message.role, content: message.content });
  }
  return result;
}
