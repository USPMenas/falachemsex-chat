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
import {
  loadDisclaimerAck,
  loadPrivacyAck,
  saveDisclaimerAck,
  savePrivacyAck,
} from '../../services/storage/preferenceStorage';
import { DISCLAIMER_VERSION } from '../../data/disclaimer';
import { LiveRegions, type LiveMessage } from '../../components/common/LiveRegions';
import { I18nContext, messagesFor } from '../../i18n';

const TOAST_MS = 3500;

function StateProviders({ children }: { children: ReactNode }) {
  const { store, sessionStore, chatService, revealDelayMs } = useServices();
  const preferencesApi = usePreferences(store);
  const { language } = preferencesApi.preferences;
  const t = messagesFor(language);

  /* ---------- UI: diálogos, toast, anúncios, drawer ---------- */
  // Primeira visita (ou texto novo): a nota de esclarecimento abre sozinha.
  const [dialog, setDialog] = useState<DialogKind | null>(() =>
    loadDisclaimerAck(store, DISCLAIMER_VERSION) ? null : 'disclaimer',
  );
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
      openDisclaimer: () => {
        setDrawerOpen(false);
        setDialog('disclaimer');
      },
      closeDisclaimer: () => {
        saveDisclaimerAck(store, DISCLAIMER_VERSION);
        setDialog(null);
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
      store,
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
  const conversationsApi = useConversations(
    store,
    (reason) => showToast(reason === 'quota' ? t.status.storageQuota : t.status.storageFailed),
    sessionStore,
  );
  const chatApi = useChat({
    service: chatService,
    profile: preferencesApi.preferences.profile,
    language,
    messages: t,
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
        showToast(t.status.deleted);
      },
      deleteAllConversations: () => {
        cancelFor();
        dispatch({ type: 'deleteAll' });
        showToast(t.status.deletedAll);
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
    [conversationsApi, chatApi, chatService.mode, cancelFor, dispatch, showToast, t],
  );

  return (
    <PreferencesContext.Provider value={preferencesApi}>
      <I18nContext.Provider value={t}>
        <UiContext.Provider value={ui}>
          <ChatContext.Provider value={chat}>
            {children}
            <LiveRegions live={live} />
          </ChatContext.Provider>
        </UiContext.Provider>
      </I18nContext.Provider>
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
