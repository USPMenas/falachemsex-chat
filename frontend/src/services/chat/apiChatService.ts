import type { ChatRequest, ChatResponse, ChatService, SendOptions } from '../../types/api';
import { ChatServiceError } from './errors';
import { parseChatResponse } from './validation';

export interface ApiChatServiceOptions {
  baseUrl: string;
  /** Tempo máximo por tentativa. */
  timeoutMs?: number;
  /** Repetições automáticas para falhas transitórias (rede/5xx). Nunca para 4xx ou cancelamento. */
  maxRetries?: number;
  retryDelayMs?: number;
  fetchImpl?: typeof fetch;
}

export const CHAT_ENDPOINT = '/api/v1/chat';

/**
 * Cliente do backend RAG. Não conhece o provedor do modelo nem guarda chaves:
 * a chave do modelo vive exclusivamente no servidor.
 *
 * Evolução prevista: streaming por SSE/ReadableStream. Quando existir, adicionar um método
 * `streamMessage` que entregue fragmentos; `useChat` já trata o estado `streaming`.
 */
export class ApiChatService implements ChatService {
  readonly mode = 'api' as const;
  private readonly endpoint: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: ApiChatServiceOptions) {
    let base: URL;
    try {
      base = new URL(options.baseUrl);
    } catch (cause) {
      throw new ChatServiceError('config', { cause });
    }
    if (
      base.protocol !== 'https:' &&
      base.hostname !== 'localhost' &&
      base.hostname !== '127.0.0.1'
    ) {
      throw new ChatServiceError('config');
    }
    this.endpoint = new URL(CHAT_ENDPOINT, base).href;
    // Above the backend's 35 s deadline, so the backend always answers first (with a fallback if needed).
    this.timeoutMs = options.timeoutMs ?? 45000;
    this.maxRetries = options.maxRetries ?? 1;
    this.retryDelayMs = options.retryDelayMs ?? 800;
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args));
  }

  async sendMessage(request: ChatRequest, options: SendOptions = {}): Promise<ChatResponse> {
    let attempt = 0;
    for (;;) {
      try {
        return await this.attempt(request, options.signal);
      } catch (error) {
        const canRetry =
          error instanceof ChatServiceError &&
          error.retryable &&
          attempt < this.maxRetries &&
          !options.signal?.aborted;
        if (!canRetry) throw error;
        attempt += 1;
        await delay(this.retryDelayMs * attempt, options.signal);
      }
    }
  }

  private async attempt(request: ChatRequest, outerSignal?: AbortSignal): Promise<ChatResponse> {
    if (outerSignal?.aborted) throw new ChatServiceError('aborted');
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);
    const onOuterAbort = () => controller.abort();
    outerSignal?.addEventListener('abort', onOuterAbort, { once: true });

    try {
      let response: Response;
      try {
        response = await this.fetchImpl(this.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(request),
          signal: controller.signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        });
      } catch (cause) {
        if (timedOut) throw new ChatServiceError('timeout', { cause });
        if (outerSignal?.aborted) throw new ChatServiceError('aborted', { cause });
        throw new ChatServiceError('network', { cause });
      }

      if (!response.ok) {
        if (response.status === 429) throw new ChatServiceError('rate-limit');
        if (response.status === 408) throw new ChatServiceError('timeout');
        throw new ChatServiceError(response.status >= 500 ? 'server' : 'client');
      }

      let body: unknown;
      try {
        body = await response.json();
      } catch (cause) {
        if (timedOut) throw new ChatServiceError('timeout', { cause });
        if (outerSignal?.aborted) throw new ChatServiceError('aborted', { cause });
        throw new ChatServiceError('invalid-response', { cause });
      }
      return parseChatResponse(body);
    } finally {
      clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onOuterAbort);
    }
  }
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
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
