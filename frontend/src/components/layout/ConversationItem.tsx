import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import type { Conversation } from '../../types/chat';
import { useDismiss } from '../../hooks/useDismiss';
import { RENAME_MAX } from '../../utils/text';
import { useT } from '../../i18n';
import styles from './Sidebar.module.css';

interface ConversationItemProps {
  conversation: Conversation;
  active: boolean;
  onSelect: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
}

export function ConversationItem({
  conversation,
  active,
  onSelect,
  onRename,
  onDelete,
}: ConversationItemProps) {
  const t = useT().conversation;
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(conversation.title);
  const itemRef = useRef<HTMLLIElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuId = useId();
  const inputId = useId();

  useDismiss(itemRef, menuOpen, (reason) => {
    setMenuOpen(false);
    if (reason === 'escape') triggerRef.current?.focus();
  });

  useEffect(() => {
    if (menuOpen) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [menuOpen]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const startRename = () => {
    setMenuOpen(false);
    setDraft(conversation.title);
    setEditing(true);
  };

  const finishRename = (commit: boolean) => {
    if (!editing) return;
    if (commit && draft.trim()) onRename(draft);
    setEditing(false);
    requestAnimationFrame(() => selectRef.current?.focus());
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    const index = items.indexOf(document.activeElement as HTMLElement);
    let next: number | null = null;
    if (event.key === 'ArrowDown') next = (index + 1) % items.length;
    if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = items.length - 1;
    if (event.key === 'Tab') setMenuOpen(false);
    if (next !== null) {
      event.preventDefault();
      items[next]?.focus();
    }
  };

  return (
    <li ref={itemRef} className={`${styles.item} ${active ? styles.itemActive : ''}`}>
      {editing ? (
        <div className={styles.renameWrap}>
          <label htmlFor={inputId} className="visually-hidden">
            {t.renameLabel}
          </label>
          <input
            id={inputId}
            ref={inputRef}
            className={styles.renameInput}
            value={draft}
            maxLength={RENAME_MAX}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                finishRename(true);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                finishRename(false);
              }
            }}
            onBlur={() => finishRename(true)}
          />
        </div>
      ) : (
        <div className={styles.itemRow}>
          <button
            ref={selectRef}
            type="button"
            className={styles.itemSelect}
            onClick={onSelect}
            aria-current={active ? 'page' : undefined}
          >
            <span aria-hidden="true" className={styles.dot} />
            <span className={styles.itemTitle}>{conversation.title}</span>
            {active && <span className="visually-hidden">{t.current}</span>}
          </button>
          <button
            ref={triggerRef}
            type="button"
            className={styles.itemMenuButton}
            aria-label={t.options(conversation.title)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? menuId : undefined}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MoreHorizontal aria-hidden="true" size={18} />
          </button>
        </div>
      )}
      {menuOpen && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={t.actions(conversation.title)}
          className={styles.menu}
          onKeyDown={onMenuKeyDown}
          tabIndex={-1}
        >
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className={styles.menuItem}
            onClick={startRename}
          >
            <Pencil aria-hidden="true" size={17} />
            {t.rename}
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className={`${styles.menuItem} ${styles.menuItemDanger}`}
            onClick={() => {
              // O foco volta ao botão de opções se a exclusão for cancelada.
              triggerRef.current?.focus();
              setMenuOpen(false);
              onDelete();
            }}
          >
            <Trash2 aria-hidden="true" size={17} />
            {t.delete}
          </button>
        </div>
      )}
    </li>
  );
}
