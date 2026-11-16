import type { ChatErrorKind } from '../../types/api';
import { messagesFor, DEFAULT_LANGUAGE, type Messages } from '../../i18n';

/** Mensagens exibidas à pessoa (src/i18n): nunca expõem detalhes internos. */
const USER_MESSAGES: Record<ChatErrorKind, string> = messagesFor(DEFAULT_LANGUAGE).errors;

export class ChatServiceError extends Error {
  readonly kind: ChatErrorKind;
  /** Erros transitórios, que o serviço pode repetir automaticamente uma vez. */
  readonly retryable: boolean;

  constructor(kind: ChatErrorKind, options?: { cause?: unknown }) {
    super(USER_MESSAGES[kind], options);
    this.name = 'ChatServiceError';
    this.kind = kind;
    this.retryable = kind === 'network' || kind === 'server';
  }

  get userMessage(): string {
    return USER_MESSAGES[this.kind];
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof ChatServiceError && error.kind === 'aborted') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

/** A mensagem do erro no idioma de `messages` (pt-BR sem argumento). */
export function toUserMessage(error: unknown, messages?: Messages): string {
  const texts = messages?.errors ?? USER_MESSAGES;
  return error instanceof ChatServiceError ? texts[error.kind] : texts.server;
}
