/**
 * Cliente mínimo da API da OpenAI usado pelo RAG local (desenvolvimento).
 * As chamadas vão para o proxy do `npm run dev` (`/openai-dev`), que acrescenta a chave no
 * servidor local: o navegador nunca recebe a chave. Em produção, este fluxo deve morar no
 * backend (ver docs/INTEGRACAO_RAG.md).
 */
import { ChatServiceError } from '../chat/errors';

const EMBEDDING_BATCH = 100;

export interface OpenAiClientOptions {
  /** Base das rotas `/embeddings` e `/responses` (ex.: "/openai-dev"). */
  baseUrl: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class OpenAiClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OpenAiClientOptions) {
    if (!options.baseUrl) throw new ChatServiceError('config');
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.timeoutMs = options.timeoutMs ?? 60_000;
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args));
  }

  /** Gera embeddings em lotes, preservando a ordem das entradas. */
  async embed(
    inputs: string[],
    options: { model: string; dimensions?: number; signal?: AbortSignal },
  ): Promise<number[][]> {
    const result: number[][] = [];
    for (let i = 0; i < inputs.length; i += EMBEDDING_BATCH) {
      const body = await this.post(
        '/embeddings',
        {
          model: options.model,
          input: inputs.slice(i, i + EMBEDDING_BATCH),
          ...(options.dimensions ? { dimensions: options.dimensions } : {}),
        },
        options.signal,
      );
      const data = (body as { data?: Array<{ index: number; embedding: number[] }> }).data;
      if (!Array.isArray(data)) throw new ChatServiceError('invalid-response');
      data
        .slice()
        .sort((a, b) => a.index - b.index)
        .forEach((item) => result.push(item.embedding));
    }
    return result;
  }

  /** POST /v1/responses. Devolve o texto da primeira mensagem de saída (ou erro em caso de recusa). */
  async respond(request: Record<string, unknown>, signal?: AbortSignal): Promise<string> {
    const body = (await this.post('/responses', request, signal)) as {
      output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
    };
    const message = body.output?.find((item) => item.type === 'message');
    const part = message?.content?.find((c) => c.type === 'output_text' || c.type === 'refusal');
    if (!part) throw new ChatServiceError('invalid-response');
    if (part.type === 'refusal') throw new ChatServiceError('client');
    return part.text ?? '';
  }

  private async post(path: string, payload: unknown, outerSignal?: AbortSignal): Promise<unknown> {
    if (outerSignal?.aborted) throw new ChatServiceError('aborted');
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);
    const onAbort = () => controller.abort();
    outerSignal?.addEventListener('abort', onAbort, { once: true });
    try {
      let response: Response;
      try {
        response = await this.fetchImpl(`${this.baseUrl}${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } catch (cause) {
        if (timedOut) throw new ChatServiceError('timeout', { cause });
        if (outerSignal?.aborted) throw new ChatServiceError('aborted', { cause });
        throw new ChatServiceError('network', { cause });
      }
      if (!response.ok) {
        if (response.status === 401 || response.status === 403)
          throw new ChatServiceError('config');
        if (response.status === 429) throw new ChatServiceError('rate-limit');
        throw new ChatServiceError(response.status >= 500 ? 'server' : 'client');
      }
      try {
        return await response.json();
      } catch (cause) {
        throw new ChatServiceError(outerSignal?.aborted ? 'aborted' : 'invalid-response', {
          cause,
        });
      }
    } finally {
      clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onAbort);
    }
  }
}
