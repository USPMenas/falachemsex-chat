/**
 * RAG executado inteiramente no navegador, chamando a API da OpenAI diretamente.
 * SOMENTE PARA DESENVOLVIMENTO LOCAL: as chamadas passam pelo proxy do `npm run dev`, que
 * guarda a chave. Nunca é incluído no build de produção: ver createChatService() e vite.config.ts.
 *
 * Fluxo: documentos (knowledge/*.md) → trechos → embeddings (cache no IndexedDB)
 *        pergunta → embedding → trechos mais parecidos → /v1/responses com JSON estruturado
 *        → resposta + fontes + nível de segurança.
 */
import type { ChatRequest, ChatResponse, ChatService, SendOptions } from '../../types/api';
import type { Citation, SafetyLevel } from '../../types/chat';
import { createId } from '../../utils/id';
import { ChatServiceError } from '../chat/errors';
import { detectUrgency } from '../safety/urgencyDetection';
import { chunkDocument } from './chunking';
import { loadKnowledgeDocuments, type KnowledgeDocument } from './documents';
import { hashKey, readCachedIndex, writeCachedIndex } from './indexCache';
import { OpenAiClient } from './openAiClient';
import { buildResponsesRequest, parseModelOutput } from './prompt';
import { searchIndex, type IndexedChunk } from './vectorIndex';

export interface BrowserRagConfig {
  /** Base do proxy local da OpenAI (ex.: "/openai-dev"). */
  baseUrl: string;
  model: string;
  embeddingModel: string;
  embeddingDimensions?: number;
  topK?: number;
  minScore?: number;
  /** Injetáveis para testes. */
  documents?: KnowledgeDocument[];
  fetchImpl?: typeof fetch;
  useCache?: boolean;
}

const SEVERITY: Record<SafetyLevel, number> = { normal: 0, attention: 1, urgent: 2 };

export class BrowserRagChatService implements ChatService {
  readonly mode = 'direct' as const;
  private readonly client: OpenAiClient;
  private readonly documents: KnowledgeDocument[];
  private indexPromise: Promise<IndexedChunk[]> | null = null;

  constructor(private readonly config: BrowserRagConfig) {
    this.client = new OpenAiClient({ baseUrl: config.baseUrl, fetchImpl: config.fetchImpl });
    this.documents = config.documents ?? loadKnowledgeDocuments();
  }

  /** Monta (ou lê do cache) o índice vetorial uma única vez por sessão. */
  private getIndex(): Promise<IndexedChunk[]> {
    this.indexPromise ??= this.buildIndex().catch((error: unknown) => {
      this.indexPromise = null; // permite nova tentativa na próxima pergunta
      throw error;
    });
    return this.indexPromise;
  }

  private async buildIndex(): Promise<IndexedChunk[]> {
    const chunks = this.documents.flatMap((doc) => chunkDocument(doc));
    if (!chunks.length) return [];
    const { embeddingModel, embeddingDimensions, useCache = true } = this.config;
    const inputs = chunks.map((c) => `${c.heading}\n\n${c.text}`);
    const key = await hashKey([embeddingModel, String(embeddingDimensions ?? ''), ...inputs]);
    if (useCache) {
      const cached = await readCachedIndex(key);
      if (cached) return cached;
    }
    // Sem o sinal da pergunta: o índice é compartilhado e não deve ser cancelado pelo botão Parar.
    const embeddings = await this.client.embed(inputs, {
      model: embeddingModel,
      dimensions: embeddingDimensions,
    });
    const index = chunks.map((chunk, i) => ({ ...chunk, embedding: embeddings[i]! }));
    if (useCache) await writeCachedIndex(key, index);
    return index;
  }

  async sendMessage(request: ChatRequest, options: SendOptions = {}): Promise<ChatResponse> {
    const { signal } = options;
    const index = await abortable(this.getIndex(), signal);

    // Perguntas de continuação ("E com benzodiazepínicos?") usam a pergunta anterior como contexto.
    const previousQuestion = [...request.history].reverse().find((m) => m.role === 'user')?.content;
    const query = previousQuestion ? `${previousQuestion}\n${request.message}` : request.message;
    const [queryEmbedding] = await this.client.embed([query], {
      model: this.config.embeddingModel,
      dimensions: this.config.embeddingDimensions,
      signal,
    });
    const hits = searchIndex(index, queryEmbedding!, {
      topK: this.config.topK ?? 5,
      minScore: this.config.minScore ?? 0.25,
    });

    const text = await this.client.respond(
      buildResponsesRequest(this.config.model, request, hits),
      signal,
    );
    const output = parseModelOutput(text);
    if (!output) throw new ChatServiceError('invalid-response');

    // Citações: documentos dos trechos que o modelo declarou ter usado.
    const citations: Citation[] = [];
    const reviewDates: string[] = [];
    for (const sourceId of output.sourceIds) {
      const hit = hits[Number(sourceId.replace(/\D/g, '')) - 1];
      const doc = hit && this.documents.find((d) => d.id === hit.documentId);
      if (!hit || !doc || citations.some((c) => c.documentId === doc.id)) continue;
      citations.push({
        id: doc.id,
        title: doc.title,
        publisher: doc.source,
        year: doc.year,
        url: doc.url,
        documentId: doc.id,
        chunkId: hit.id,
      });
      if (doc.reviewedAt) reviewDates.push(doc.reviewedAt);
    }

    // A triagem local nunca é rebaixada pelo modelo.
    const local: SafetyLevel = detectUrgency(request.message).urgent ? 'urgent' : 'normal';
    const safetyLevel = SEVERITY[local] > SEVERITY[output.safetyLevel] ? local : output.safetyLevel;

    return {
      messageId: createId('msg'),
      content: output.content,
      citations,
      safetyLevel,
      // Data mais antiga entre as fontes usadas (conservador).
      ...(reviewDates.length ? { reviewedAt: reviewDates.sort()[0] } : {}),
    };
  }
}

function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new ChatServiceError('aborted'));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new ChatServiceError('aborted'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}
