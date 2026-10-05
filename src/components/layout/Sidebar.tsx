import { ArrowUpRight, BookOpen, Lock, Plus, Trash2, X } from 'lucide-react';
import { useChatContext, useUi } from '../../app/providers/contexts';
import { MESSAGE_INPUT_ID } from '../../app/ids';
import { SITE_URL } from '../../data/site';
import { LogoMark } from '../common/Logo';
import { ConversationItem } from './ConversationItem';
import styles from './Sidebar.module.css';

export function Sidebar() {
  const chat = useChatContext();
  const ui = useUi();
  const empty = chat.conversations.length === 0;

  const focusComposer = () => {
    requestAnimationFrame(() => document.getElementById(MESSAGE_INPUT_ID)?.focus());
  };

  return (
    <aside className={styles.sidebar} aria-label="Conversas e navegação">
      <div className={styles.brandRow}>
        {/* Marca sem link: o acesso ao site fica só em "Ir para o site FalaChemsex", no rodapé. */}
        <div className={styles.brand}>
          <LogoMark />
          <span className={styles.brandText}>
            <span className={styles.brandName}>
              Fala<span className={styles.brandAccent}>Chemsex</span>
            </span>
            <span className={styles.brandSub}>Chat</span>
          </span>
        </div>
        <button
          type="button"
          className={styles.closeDrawer}
          onClick={() => ui.setDrawerOpen(false)}
          aria-label="Fechar menu de conversas"
        >
          <X aria-hidden="true" size={20} />
        </button>
      </div>

      <div className={styles.newWrap}>
        <button
          type="button"
          className={styles.newButton}
          onClick={() => {
            chat.select(null);
            ui.setDrawerOpen(false);
            focusComposer();
          }}
        >
          <Plus aria-hidden="true" size={18} strokeWidth={2.5} />
          Nova conversa
        </button>
      </div>

      <nav className={styles.history} aria-labelledby="history-title">
        <h2 id="history-title" className={styles.historyTitle}>
          Conversas
        </h2>
        {empty ? (
          <p className={styles.empty}>
            Nenhuma conversa salva ainda. Suas perguntas aparecerão aqui.
          </p>
        ) : (
          <ul className={styles.list}>
            {chat.conversations.map((conversation) => (
              <ConversationItem
                key={conversation.id}
                conversation={conversation}
                active={conversation.id === chat.activeConversationId}
                onSelect={() => {
                  chat.select(conversation.id);
                  ui.setDrawerOpen(false);
                }}
                onRename={(title) => chat.rename(conversation.id, title)}
                onDelete={() =>
                  ui.confirm({
                    title: 'Excluir esta conversa?',
                    description: `A conversa “${conversation.title}” será removida deste navegador. Essa ação não pode ser desfeita.`,
                    confirmLabel: 'Excluir',
                    onConfirm: () => chat.deleteConversation(conversation.id),
                  })
                }
              />
            ))}
          </ul>
        )}
      </nav>

      <div className={styles.footer}>
        <a href={SITE_URL} target="_blank" rel="noopener noreferrer" className={styles.siteLink}>
          <span className={styles.siteLinkLabel}>
            <span aria-hidden="true" className={styles.siteIcon}>
              <BookOpen size={16} strokeWidth={2.2} />
            </span>
            Ir para o site FalaChemsex
          </span>
          <ArrowUpRight aria-hidden="true" size={16} strokeWidth={2.4} />
          <span className="visually-hidden">(abre em nova aba)</span>
        </a>
        <div className={styles.footerActions}>
          <button type="button" className={styles.footerButton} onClick={ui.openPrivacy}>
            <Lock aria-hidden="true" size={17} />
            Privacidade e anonimato
          </button>
          <button
            type="button"
            className={`${styles.footerButton} ${styles.dangerButton}`}
            disabled={empty}
            onClick={() =>
              ui.confirm({
                title: 'Apagar todas as conversas?',
                description:
                  'Todo o histórico salvo neste navegador será removido. Essa ação não pode ser desfeita.',
                confirmLabel: 'Apagar tudo',
                onConfirm: chat.deleteAllConversations,
              })
            }
          >
            <Trash2 aria-hidden="true" size={17} />
            Apagar todas as conversas
          </button>
        </div>
        <p className={styles.note}>
          {chat.persistent
            ? 'Suas conversas ficam somente neste navegador.'
            : 'Este navegador não permite salvar: as conversas somem ao recarregar a página.'}
        </p>
      </div>
    </aside>
  );
}
