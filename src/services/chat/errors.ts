import type { ChatErrorKind } from '../../types/api';

/** Mensagens exibidas à pessoa. Nunca expõem detalhes internos (status, stack, corpo da resposta). */
const USER_MESSAGES: Record<ChatErrorKind, string> = {
  aborted: 'Resposta interrompida.',
  timeout: 'A resposta demorou mais do que o esperado. Tente novamente em instantes.',
  network: 'Não foi possível conectar. Verifique sua conexão e tente novamente.',
  client: 'Não foi possível processar esta pergunta. Tente reformular e enviar novamente.',
  'rate-limit': 'Muitas perguntas em pouco tempo. Aguarde um instante e tente novamente.',
  server: 'O serviço está indisponível no momento. Tente novamente em instantes.',
  'invalid-response': 'Recebemos uma resposta inesperada. Tente novamente em instantes.',
  config:
    'O serviço de respostas não está configurado corretamente (confira a chave ou o endereço configurado).',
};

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

export function toUserMessage(error: unknown): string {
  return error instanceof ChatServiceError ? error.userMessage : USER_MESSAGES.server;
}
