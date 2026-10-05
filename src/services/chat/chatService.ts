import type { ChatRequest, ChatResponse, ChatService, SendOptions } from '../../types/api';
import { ApiChatService } from './apiChatService';
import { MockChatService } from './mockChatService';

export type { ChatService } from '../../types/api';

/** Carrega a implementação sob demanda (o código do RAG local só é baixado se for usado). */
class LazyChatService implements ChatService {
  private instance: Promise<ChatService> | null = null;
  constructor(
    readonly mode: ChatService['mode'],
    private readonly load: () => Promise<ChatService>,
  ) {}
  async sendMessage(request: ChatRequest, options?: SendOptions): Promise<ChatResponse> {
    this.instance ??= this.load();
    return (await this.instance).sendMessage(request, options);
  }
}

/**
 * Escolhe a implementação pelo ambiente, nesta ordem:
 * 1. `VITE_API_BASE_URL` → ApiChatService (backend RAG; caminho de produção);
 * 2. somente em `npm run dev` com OPENAI_API_KEY no .env.local → RAG no navegador, chamando a
 *    OpenAI pelo proxy local do Vite (a chave fica no servidor de desenvolvimento);
 * 3. caso contrário → MockChatService (respostas simuladas, nada sai do navegador).
 */
export function createChatService(
  env: Partial<ImportMetaEnv> = import.meta.env,
  openAiProxy: string = __OPENAI_DEV_PROXY__,
): ChatService {
  const base = env.VITE_API_BASE_URL?.trim();
  if (base) return new ApiChatService({ baseUrl: base });

  // `import.meta.env.DEV` é falso no build: este bloco (e o import dinâmico) somem do bundle.
  if (import.meta.env.DEV && openAiProxy) {
    const config = {
      baseUrl: openAiProxy,
      model: env.VITE_OPENAI_MODEL?.trim() || 'gpt-6-luna',
      embeddingModel: env.VITE_OPENAI_EMBEDDING_MODEL?.trim() || 'text-embedding-3-small',
      embeddingDimensions: 512,
    };
    return new LazyChatService('direct', async () => {
      const { BrowserRagChatService } = await import('../rag/browserRagChatService');
      return new BrowserRagChatService(config);
    });
  }

  return new MockChatService();
}
