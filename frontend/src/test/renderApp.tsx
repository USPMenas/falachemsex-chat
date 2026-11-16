import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../app/App';
import { AppProviders } from '../app/providers/AppProviders';
import { MockChatService } from '../services/chat/mockChatService';
import { createLocalStore, type KeyValueStore } from '../services/storage/storageDriver';
import { saveDisclaimerAck } from '../services/storage/preferenceStorage';
import { DISCLAIMER_VERSION } from '../data/disclaimer';
import type { ChatRequest, ChatResponse, ChatService, SendOptions } from '../types/api';

export function renderApp(
  options: {
    chatService?: ChatService;
    store?: KeyValueStore;
    /** Por padrão a nota de esclarecimento já foi lida, para não cobrir a tela nos testes. */
    showDisclaimer?: boolean;
  } = {},
) {
  const user = userEvent.setup();
  const chatService = options.chatService ?? new MockChatService({ latency: () => 0 });
  const store = options.store ?? createLocalStore();
  if (!options.showDisclaimer) saveDisclaimerAck(store, DISCLAIMER_VERSION);
  const utils = render(
    <AppProviders services={{ chatService, store, revealDelayMs: 0 }}>
      <App />
    </AppProviders>,
  );
  return { user, chatService, store, ...utils };
}

/** Serviço controlado manualmente: cada chamada fica pendente até resolve/reject ou abort. */
export function createControlledService() {
  const calls: Array<{
    request: ChatRequest;
    resolve: (r: ChatResponse) => void;
    reject: (e: unknown) => void;
    signal?: AbortSignal;
  }> = [];
  const service: ChatService = {
    mode: 'mock',
    sendMessage(request: ChatRequest, options?: SendOptions) {
      return new Promise<ChatResponse>((resolve, reject) => {
        options?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        );
        calls.push({ request, resolve, reject, signal: options?.signal });
      });
    },
  };
  return { service, calls };
}

export function makeResponse(content: string, extra: Partial<ChatResponse> = {}): ChatResponse {
  return { messageId: 'msg_test', content, citations: [], safetyLevel: 'normal', ...extra };
}
