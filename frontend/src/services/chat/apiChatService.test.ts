import { ApiChatService } from './apiChatService';
import { ChatServiceError } from './errors';
import type { ChatRequest } from '../../types/api';

const request: ChatRequest = {
  conversationId: 'conv_1',
  message: 'Misturar álcool com GHB é perigoso?',
  profile: 'user',
  language: 'pt-BR',
  history: [],
};

const okBody = {
  messageId: 'msg_1',
  content: 'A combinação pode aumentar…',
  citations: [
    {
      id: 's1',
      title: 'Manual Chemsex',
      year: 2023,
      url: 'https://exemplo.org/m',
      chunkId: 'c-42',
    },
  ],
  safetyLevel: 'attention',
  reviewedAt: '2026-08-01',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function service(
  fetchImpl: typeof fetch,
  extra: Partial<ConstructorParameters<typeof ApiChatService>[0]> = {},
) {
  return new ApiChatService({
    baseUrl: 'https://api.exemplo.org',
    fetchImpl,
    retryDelayMs: 0,
    ...extra,
  });
}

async function expectKind(promise: Promise<unknown>, kind: string) {
  await expect(promise).rejects.toBeInstanceOf(ChatServiceError);
  await promise.catch((e: ChatServiceError) => expect(e.kind).toBe(kind));
}

describe('ApiChatService', () => {
  it('faz POST /api/v1/chat com o corpo do contrato e valida a resposta', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json(okBody));
    const result = await service(fetchImpl).sendMessage(request);

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('https://api.exemplo.org/api/v1/chat');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('omit');
    expect(JSON.parse(init?.body as string)).toEqual(request);
    expect(result.safetyLevel).toBe('attention');
    expect(result.citations[0]).toMatchObject({
      id: 's1',
      chunkId: 'c-42',
      url: 'https://exemplo.org/m',
    });
  });

  it('não repete erros 4xx', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json({ detail: 'interno' }, 422));
    await expectKind(service(fetchImpl).sendMessage(request), 'client');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('repete uma vez em erro 5xx e então desiste', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json({}, 503));
    await expectKind(service(fetchImpl).sendMessage(request), 'server');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('recupera após falha de rede transitória', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(json(okBody));
    await expect(service(fetchImpl).sendMessage(request)).resolves.toMatchObject({
      messageId: 'msg_1',
    });
  });

  it('trata 429 como limite de uso', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json({}, 429));
    await expectKind(service(fetchImpl).sendMessage(request), 'rate-limit');
  });

  it('rejeita resposta fora do contrato', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(json({ content: 'sem id' }));
    await expectKind(service(fetchImpl).sendMessage(request), 'invalid-response');
  });

  it('rejeita corpo que não é JSON', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('<html>', { status: 200 }));
    await expectKind(service(fetchImpl).sendMessage(request), 'invalid-response');
  });

  it('aplica timeout', async () => {
    const fetchImpl: typeof fetch = (_url, init) =>
      new Promise((_, reject) =>
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        ),
      );
    await expectKind(
      service(fetchImpl, { timeoutMs: 10, maxRetries: 0 }).sendMessage(request),
      'timeout',
    );
  });

  it('respeita o cancelamento pelo AbortController sem repetir', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_, reject) =>
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          ),
        ),
    );
    const promise = service(fetchImpl).sendMessage(request, { signal: controller.signal });
    controller.abort();
    await expectKind(promise, 'aborted');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('não expõe detalhes internos nas mensagens de erro', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json({ trace: 'stack secreta' }, 500));
    const error = await service(fetchImpl, { maxRetries: 0 })
      .sendMessage(request)
      .catch((e: ChatServiceError) => e);
    expect((error as ChatServiceError).message).not.toMatch(/500|stack/);
  });

  it('recusa URL base sem HTTPS fora de localhost', () => {
    expect(() => new ApiChatService({ baseUrl: 'http://api.exemplo.org' })).toThrow(
      ChatServiceError,
    );
    expect(() => new ApiChatService({ baseUrl: 'http://localhost:8000' })).not.toThrow();
  });
});
