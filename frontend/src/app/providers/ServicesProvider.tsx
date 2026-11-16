import { useState, type ReactNode } from 'react';
import { ServicesContext, type Services } from './contexts';
import { createChatService } from '../../services/chat/chatService';
import { createLocalStore, createSessionStore } from '../../services/storage/storageDriver';

export type { Services } from './contexts';

/** Injeta dependências externas (serviço de chat e armazenamento). Testes passam implementações próprias. */
export function ServicesProvider({
  services,
  children,
}: {
  services?: Partial<Services>;
  children: ReactNode;
}) {
  const [value] = useState<Services>(() => ({
    chatService: services?.chatService ?? createChatService(),
    store: services?.store ?? createLocalStore(),
    sessionStore: services?.sessionStore ?? createSessionStore(),
    revealDelayMs: services?.revealDelayMs,
  }));
  return <ServicesContext.Provider value={value}>{children}</ServicesContext.Provider>;
}
