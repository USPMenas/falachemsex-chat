import { chunkDocument } from './chunking';
import { loadKnowledgeDocuments, parseDocument } from './documents';
import { cosineSimilarity, searchIndex } from './vectorIndex';
import { buildResponsesRequest, parseModelOutput } from './prompt';
import { BrowserRagChatService } from './browserRagChatService';
import { createChatService } from '../chat/chatService';
import type { ChatRequest } from '../../types/api';

const doc = parseDocument(
  'ghb',
  `---
title: GHB e álcool
source: FalaChemsex USP
year: 2026
reviewedAt: 2026-08-01
url: https://falachemsexusp.web.app/
---

# GHB e álcool

## Para usuários

Misturar álcool com GHB aumenta o risco.

### Se a mistura aconteceu
Não use mais nada.

## Para profissionais

Depressão aditiva do SNC.`,
);

describe('documentos e chunking', () => {
  it('lê o front matter', () => {
    expect(doc).toMatchObject({ title: 'GHB e álcool', year: 2026, reviewedAt: '2026-08-01' });
  });

  it('divide por seções levando o caminho de títulos', () => {
    const chunks = chunkDocument(doc);
    expect(chunks.map((c) => c.heading)).toEqual([
      'GHB e álcool › Para usuários',
      'GHB e álcool › Para usuários › Se a mistura aconteceu',
      'GHB e álcool › Para profissionais',
    ]);
    expect(chunks[1]!.text).toBe('Não use mais nada.');
  });

  it('respeita o tamanho máximo sem quebrar parágrafos', () => {
    const long = parseDocument('x', `## A\n\n${'a'.repeat(700)}\n\n${'b'.repeat(700)}`);
    expect(chunkDocument(long, { maxChars: 1000 })).toHaveLength(2);
  });

  it('carrega os documentos da pasta knowledge/', () => {
    const docs = loadKnowledgeDocuments();
    expect(docs.length).toBeGreaterThanOrEqual(7);
    expect(docs.every((d) => d.title && d.body)).toBe(true);
  });
});

describe('busca vetorial', () => {
  it('ordena por similaridade e aplica o limiar', () => {
    const index = [
      { id: 'a', documentId: 'a', heading: '', text: '', embedding: [1, 0] },
      { id: 'b', documentId: 'b', heading: '', text: '', embedding: [0.7, 0.7] },
      { id: 'c', documentId: 'c', heading: '', text: '', embedding: [0, 1] },
    ];
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(searchIndex(index, [1, 0], { topK: 5, minScore: 0.5 }).map((h) => h.id)).toEqual([
      'a',
      'b',
    ]);
  });
});

describe('prompt', () => {
  const request: ChatRequest = {
    conversationId: 'c',
    message: 'Pergunta?',
    profile: 'health-professional',
    language: 'pt-BR',
    history: [{ role: 'user', content: 'antes' }],
  };

  it('monta a chamada com perfil, histórico, trechos e JSON estruturado', () => {
    const body = buildResponsesRequest('modelo-x', request, [
      { id: 'ghb#1', documentId: 'ghb', heading: 'GHB', text: 'Trecho', embedding: [], score: 0.9 },
    ]) as {
      model: string;
      input: Array<{ role: string; content: string }>;
      text: unknown;
      store: boolean;
    };
    expect(body.model).toBe('modelo-x');
    expect(body.store).toBe(false);
    expect(body.input[0]!.content).toMatch(/Profissional da saúde/);
    expect(body.input[1]).toEqual({ role: 'user', content: 'antes' });
    expect(body.input[2]!.content).toMatch(/\[S1\] \(GHB\)\nTrecho[\s\S]*PERGUNTA: Pergunta\?/);
    expect(body.text).toMatchObject({ format: { type: 'json_schema', strict: true } });
  });

  it('valida a saída do modelo', () => {
    expect(parseModelOutput('{"content":"Oi","safetyLevel":"normal","sourceIds":["S1"]}')).toEqual({
      content: 'Oi',
      safetyLevel: 'normal',
      sourceIds: ['S1'],
    });
    expect(parseModelOutput('não é json')).toBeNull();
    expect(parseModelOutput('{"content":""}')).toBeNull();
  });
});

describe('BrowserRagChatService', () => {
  // Embeddings falsos: vetor [1,0] para textos sobre GHB, [0,1] para o resto.
  const fakeEmbedding = (text: string) => (/ghb|álcool|mistura/i.test(text) ? [1, 0] : [0, 1]);

  function makeFetch(modelOutput: object) {
    return vi.fn<typeof fetch>(async (url, init) => {
      const body = JSON.parse(init!.body as string) as { input: unknown };
      if (String(url).endsWith('/embeddings')) {
        const inputs = body.input as string[];
        return Response.json({
          data: inputs.map((t, index) => ({ index, embedding: fakeEmbedding(t) })),
        });
      }
      return Response.json({
        output: [
          { type: 'reasoning' },
          {
            type: 'message',
            content: [{ type: 'output_text', text: JSON.stringify(modelOutput) }],
          },
        ],
      });
    });
  }

  const request: ChatRequest = {
    conversationId: 'c',
    message: 'Misturar álcool com GHB é perigoso?',
    profile: 'user',
    language: 'pt-BR',
    history: [],
  };

  it('recupera trechos, chama o modelo e devolve fontes do documento usado', async () => {
    const fetchImpl = makeFetch({
      content: 'Sim, é perigoso.',
      safetyLevel: 'attention',
      sourceIds: ['S1'],
    });
    const service = new BrowserRagChatService({
      baseUrl: '/openai-dev',
      model: 'modelo-x',
      embeddingModel: 'emb',
      documents: [doc],
      fetchImpl,
      useCache: false,
    });
    const response = await service.sendMessage(request);
    expect(response).toMatchObject({
      content: 'Sim, é perigoso.',
      safetyLevel: 'attention',
      reviewedAt: '2026-08-01',
      citations: [{ id: 'ghb', title: 'GHB e álcool', publisher: 'FalaChemsex USP', year: 2026 }],
    });
    // O navegador chama o proxy local e não envia nenhuma chave.
    const [url, init] = fetchImpl.mock.calls.at(-1)!;
    expect(url).toBe('/openai-dev/responses');
    expect(init!.headers).not.toHaveProperty('Authorization');

    // O índice é montado uma vez só: a segunda pergunta faz 1 embedding + 1 geração.
    const before = fetchImpl.mock.calls.length;
    await service.sendMessage(request);
    expect(fetchImpl.mock.calls.length - before).toBe(2);
  });

  it('não deixa o modelo rebaixar uma urgência detectada localmente', async () => {
    const service = new BrowserRagChatService({
      baseUrl: '/openai-dev',
      model: 'm',
      embeddingModel: 'e',
      documents: [doc],
      fetchImpl: makeFetch({ content: 'Texto', safetyLevel: 'normal', sourceIds: [] }),
      useCache: false,
    });
    const response = await service.sendMessage({
      ...request,
      message: 'Meu amigo não está respondendo',
    });
    expect(response.safetyLevel).toBe('urgent');
    expect(response.citations).toEqual([]);
  });

  it('chave inválida vira erro de configuração', async () => {
    const service = new BrowserRagChatService({
      baseUrl: '/openai-dev',
      model: 'm',
      embeddingModel: 'e',
      documents: [doc],
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 401 })),
      useCache: false,
    });
    await expect(service.sendMessage(request)).rejects.toMatchObject({ kind: 'config' });
  });
});

describe('createChatService', () => {
  it('usa o mock quando não há configuração', () => {
    expect(createChatService({}, '').mode).toBe('mock');
  });

  it('usa o RAG local quando o proxy de desenvolvimento da OpenAI está ativo', () => {
    expect(createChatService({}, '/openai-dev').mode).toBe('direct');
  });

  it('dá prioridade ao backend quando VITE_API_BASE_URL existe', () => {
    expect(
      createChatService({ VITE_API_BASE_URL: 'https://api.exemplo.org' }, '/openai-dev').mode,
    ).toBe('api');
  });
});

it('não indexa o README da pasta knowledge/', () => {
  expect(loadKnowledgeDocuments().map((d) => d.id)).not.toContain('README');
});
