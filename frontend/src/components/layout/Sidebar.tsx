import { ArrowUpRight, BookOpen, Info, Lock, Plus, Trash2, X } from 'lucide-react';
import { useChatContext, useUi } from '../../app/providers/contexts';
import { MESSAGE_INPUT_ID } from '../../app/ids';
import { SITE_URL } from '../../data/site';
import { LogoMark } from '../common/Logo';
import { ConversationItem } from './ConversationItem';
import { useT } from '../../i18n';
import styles from './Sidebar.module.css';

export function Sidebar() {
  const chat = useChatContext();
  const ui = useUi();
  const t = useT();
  const s = t.sidebar;
  const empty = chat.conversations.length === 0;

  const focusComposer = () => {
    requestAnimationFrame(() => document.getElementById(MESSAGE_INPUT_ID)?.focus());
  };

  return (
    <aside className={styles.sidebar} aria-label={s.label}>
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
          aria-label={s.closeDrawer}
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
          {s.newConversation}
        </button>
      </div>

      <nav className={styles.history} aria-labelledby="history-title">
        <h2 id="history-title" className={styles.historyTitle}>
          {s.conversations}
        </h2>
        {empty ? (
          <p className={styles.empty}>{s.empty}</p>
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
                    title: s.confirmDelete.title,
                    description: s.confirmDelete.description(conversation.title),
                    confirmLabel: s.confirmDelete.confirm,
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
            {s.site}
          </span>
          <ArrowUpRight aria-hidden="true" size={16} strokeWidth={2.4} />
          <span className="visually-hidden">{t.common.opensInNewTab}</span>
        </a>
        <div className={styles.footerActions}>
          <button type="button" className={styles.footerButton} onClick={ui.openPrivacy}>
            <Lock aria-hidden="true" size={17} />
            {s.privacy}
          </button>
          <button type="button" className={styles.footerButton} onClick={ui.openDisclaimer}>
            <Info aria-hidden="true" size={17} />
            {s.disclaimer}
          </button>
          <button
            type="button"
            className={`${styles.footerButton} ${styles.dangerButton}`}
            disabled={empty}
            onClick={() =>
              ui.confirm({
                title: s.confirmDeleteAll.title,
                description: s.confirmDeleteAll.description,
                confirmLabel: s.confirmDeleteAll.confirm,
                onConfirm: chat.deleteAllConversations,
              })
            }
          >
            <Trash2 aria-hidden="true" size={17} />
            {s.deleteAll}
          </button>
        </div>
        <p className={styles.note}>{chat.persistent ? s.persistent : s.notPersistent}</p>
      </div>
    </aside>
  );
}
