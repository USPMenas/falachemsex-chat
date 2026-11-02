import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ServicesProvider, type Services } from './ServicesProvider';
import {
  ChatContext,
  PreferencesContext,
  UiContext,
  type ChatContextValue,
  type ConfirmRequest,
  type DialogKind,
  type UiApi,
  useServices,
} from './contexts';
import { usePreferences } from '../../hooks/usePreferences';
import { useConversations } from '../../hooks/useConversations';
import { useChat } from '../../hooks/useChat';
import { loadPrivacyAck, savePrivacyAck } from '../../services/storage/preferenceStorage';
import { LiveRegions, type LiveMessage } from '../../components/common/LiveRegions';

const TOAST_MS = 3500;

function StateProviders({ children }: { children: ReactNode }) {
  const { store, chatService, revealDelayMs } = useServices();
  const preferencesApi = usePreferences(store);

  /* ---------- UI: diálogos, toast, anúncios, drawer ---------- */
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [live, setLive] = useState<LiveMessage>({ polite: '', assertive: '', id: 0 });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(() => loadPrivacyAck(store));
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const announce = useCallback((message: string, politeness: 'polite' | 'assertive' = 'polite') => {
    setLive((prev) => ({ ...prev, [politeness]: message, id: prev.id + 1 }));
  }, []);

  /** Toast visual; o texto também é anunciado na região polite para leitores de tela. */
  const showToast = useCallback(
    (message: string) => {
      clearTimeout(toastTimer.current);
      setToast(message);
      announce(message);
      toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
    },
    [announce],
  );

  const acknowledgePrivacy = useCallback(() => {
    savePrivacyAck(store);
    setPrivacyAcknowledged(true);
  }, [store]);

  const ui = useMemo<UiApi>(
    () => ({
      dialog,
      confirmRequest,
      openEmergency: () => {
        setDrawerOpen(false);
        setDialog('emergency');
      },
      openPrivacy: () => {
        setDrawerOpen(false);
        setDialog('privacy');
      },
      openHelp: () => {
        setDrawerOpen(false);
        setDialog('help');
      },
      confirm: (request) => {
        setDrawerOpen(false);
        setConfirmRequest(request);
        setDialog('confirm');
      },
      closeDialog: () => {
        setDialog(null);
        setConfirmRequest(null);
      },
      toast,
      showToast,
      announce,
      drawerOpen,
      setDrawerOpen,
      privacyAcknowledged,
      acknowledgePrivacy,
    }),
    [
      dialog,
      confirmRequest,
      toast,
      showToast,
      announce,
      drawerOpen,
      privacyAcknowledged,
      acknowledgePrivacy,
    ],
  );

  /* ---------- Conversas e chat ---------- */
  const conversationsApi = useConversations(store, (reason) =>
    showToast(
      reason === 'quota'
        ? 'Não há espaço para salvar o histórico neste navegador. Apague conversas antigas.'
        : 'Não foi possível salvar o histórico neste navegador.',
    ),
  );
  const chatApi = useChat({
    service: chatService,
    profile: preferencesApi.preferences.profile,
    conversations: conversationsApi.conversations,
    activeConversationId: conversationsApi.activeConversationId,
    dispatch: conversationsApi.dispatch,
    announce,
    revealDelayMs,
  });

  const { dispatch } = conversationsApi;
  const { cancelFor } = chatApi;
  const chat = useMemo<ChatContextValue>(
    () => ({
      ...conversationsApi,
      ...chatApi,
      serviceMode: chatService.mode,
      deleteConversation: (id) => {
        cancelFor(id);
        dispatch({ type: 'delete', id });
        showToast('Conversa excluída.');
      },
      deleteAllConversations: () => {
        cancelFor();
        dispatch({ type: 'deleteAll' });
        showToast('Todas as conversas foram apagadas deste navegador.');
      },
      setFeedback: (conversationId, messageId, value) => {
        dispatch({
          type: 'updateMessage',
          conversationId,
          messageId,
          update: (m) => ({ ...m, feedback: m.feedback === value ? null : value }),
        });
      },
    }),
    [conversationsApi, chatApi, chatService.mode, cancelFor, dispatch, showToast],
  );

  return (
    <PreferencesContext.Provider value={preferencesApi}>
      <UiContext.Provider value={ui}>
        <ChatContext.Provider value={chat}>
          {children}
          <LiveRegions live={live} />
        </ChatContext.Provider>
      </UiContext.Provider>
    </PreferencesContext.Provider>
  );
}

export function AppProviders({
  services,
  children,
}: {
  services?: Partial<Services>;
  children: ReactNode;
}) {
  return (
    <ServicesProvider services={services}>
      <StateProviders>{children}</StateProviders>
    </ServicesProvider>
  );
}
