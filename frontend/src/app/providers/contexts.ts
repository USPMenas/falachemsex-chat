import { createContext, useContext } from 'react';
import type { PreferencesApi } from '../../hooks/usePreferences';
import type { ConversationsApi } from '../../hooks/useConversations';
import type { ChatApi } from '../../hooks/useChat';
import type { ChatService } from '../../types/api';
import type { KeyValueStore } from '../../services/storage/storageDriver';

export interface Services {
  chatService: ChatService;
  store: KeyValueStore;
  /** sessionStorage: os rastros do pipeline (modo dev) sobrevivem ao recarregamento. */
  sessionStore: KeyValueStore;
  /** Intervalo entre blocos ao revelar uma resposta. `undefined` = padrão (respeita movimento reduzido). */
  revealDelayMs?: number;
}

export const ServicesContext = createContext<Services | null>(null);

export type DialogKind = 'emergency' | 'privacy' | 'confirm' | 'help' | 'disclaimer';

export interface ConfirmRequest {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}

export interface UiApi {
  dialog: DialogKind | null;
  confirmRequest: ConfirmRequest | null;
  openEmergency: () => void;
  openPrivacy: () => void;
  openHelp: () => void;
  openDisclaimer: () => void;
  /** Fecha a nota de esclarecimento e lembra que ela foi lida (não reabre sozinha). */
  closeDisclaimer: () => void;
  confirm: (request: ConfirmRequest) => void;
  closeDialog: () => void;
  toast: string | null;
  showToast: (message: string) => void;
  announce: (message: string, politeness?: 'polite' | 'assertive') => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  privacyAcknowledged: boolean;
  acknowledgePrivacy: () => void;
}

export interface ChatContextValue extends ConversationsApi, ChatApi {
  serviceMode: ChatService['mode'];
  deleteConversation: (id: string) => void;
  deleteAllConversations: () => void;
  setFeedback: (conversationId: string, messageId: string, value: 'up' | 'down') => void;
}

export const PreferencesContext = createContext<PreferencesApi | null>(null);
export const UiContext = createContext<UiApi | null>(null);
export const ChatContext = createContext<ChatContextValue | null>(null);

function required<T>(value: T | null, name: string): T {
  if (!value) throw new Error(`${name} usado fora do provider correspondente`);
  return value;
}

export const usePreferencesContext = () =>
  required(useContext(PreferencesContext), 'PreferencesContext');
export const useUi = () => required(useContext(UiContext), 'UiContext');
export const useChatContext = () => required(useContext(ChatContext), 'ChatContext');
export const useServices = () => required(useContext(ServicesContext), 'ServicesContext');
