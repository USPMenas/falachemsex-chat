import {
  LEGACY_KEYS,
  STORAGE_KEYS,
  createLocalStore,
  createMemoryStore,
  type KeyValueStore,
} from './storageDriver';
import { loadConversations, saveConversations, newConversation } from './conversationStorage';
import { loadPreferences, loadPrivacyAck, savePrivacyAck } from './preferenceStorage';

const iso = (s: string) => new Date(s).toISOString();

describe('conversationStorage', () => {
  let store: KeyValueStore;
  beforeEach(() => {
    store = createLocalStore();
  });

  it('lista vazia quando não há dados', () => {
    expect(loadConversations(store)).toEqual({ conversations: [], activeConversationId: null });
  });

  it('ignora JSON inválido sem lançar exceção', () => {
    localStorage.setItem(STORAGE_KEYS.conversations, '{quebrado');
    expect(loadConversations(store).conversations).toEqual([]);
  });

  it('não interpreta versões futuras do esquema', () => {
    localStorage.setItem(
      STORAGE_KEYS.conversations,
      JSON.stringify({ version: 99, conversations: [{ id: 'x', messages: [] }] }),
    );
    expect(loadConversations(store).conversations).toEqual([]);
  });

  it('salva, recarrega e ordena por atualização mais recente', () => {
    const old = { ...newConversation('Antiga', iso('2026-01-01')), id: 'a' };
    const recent = { ...newConversation('Recente', iso('2026-02-01')), id: 'b' };
    saveConversations(store, { conversations: [old, recent], activeConversationId: 'a' });
    const loaded = loadConversations(store);
    expect(loaded.conversations.map((c) => c.id)).toEqual(['b', 'a']);
    expect(loaded.activeConversationId).toBe('a');
  });

  it('descarta conversa ativa inexistente e mensagens malformadas', () => {
    localStorage.setItem(
      STORAGE_KEYS.conversations,
      JSON.stringify({
        version: 1,
        activeConversationId: 'apagada',
        conversations: [
          {
            id: 'c1',
            title: 'Ok',
            createdAt: iso('2026-01-01'),
            updatedAt: iso('2026-01-01'),
            messages: [{ id: 'm1', role: 'user', content: 'oi' }, { role: 'hacker' }, null],
          },
        ],
      }),
    );
    const loaded = loadConversations(store);
    expect(loaded.activeConversationId).toBeNull();
    expect(loaded.conversations[0]!.messages).toHaveLength(1);
  });

  it('resposta que estava sendo gerada ao fechar a página volta como interrompida', () => {
    const conv = newConversation('X');
    conv.messages.push({
      id: 'm',
      role: 'assistant',
      content: '',
      createdAt: conv.createdAt,
      status: 'pending',
    });
    saveConversations(store, { conversations: [conv], activeConversationId: conv.id });
    expect(loadConversations(store).conversations[0]!.messages[0]!.status).toBe('stopped');
  });

  it('migra conversas do protótipo (chaves fcx.*) e remove as antigas', () => {
    localStorage.setItem(
      LEGACY_KEYS.conversations,
      JSON.stringify([
        {
          id: 'old',
          title: 'Álcool e GHB · curioso',
          createdAt: 1767225600000,
          updatedAt: 1767225600000,
          messages: [
            { id: 'u', role: 'user', text: 'Misturar?', at: 1767225600000 },
            {
              id: 'a',
              role: 'assistant',
              profile: 'pro',
              done: true,
              at: 1767225600000,
              blocks: [
                { t: 'summary', text: 'Resumo' },
                { t: 'actions', items: ['passo'] },
                { t: 'danger', title: 'ligue 192', text: null, items: ['x'] },
              ],
              sources: [{ title: 'Fonte', meta: 'Meta', href: 'https://a.org' }],
            },
          ],
        },
      ]),
    );
    const loaded = loadConversations(store);
    const [user, assistant] = loaded.conversations[0]!.messages;
    expect(user).toMatchObject({ role: 'user', content: 'Misturar?' });
    expect(assistant).toMatchObject({ profile: 'health-professional', status: 'complete' });
    expect(assistant!.blocks!.map((b) => b.type)).toEqual(['summary', 'steps', 'alert']);
    expect(assistant!.citations![0]).toMatchObject({
      title: 'Fonte',
      publisher: 'Meta',
      illustrative: true,
    });
    expect(localStorage.getItem(LEGACY_KEYS.conversations)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.conversations)).not.toBeNull();
  });

  it('informa quota excedida ao salvar', () => {
    const full: KeyValueStore = {
      ...createMemoryStore(),
      setItem: () => ({ ok: false, reason: 'quota' }),
    };
    expect(saveConversations(full, { conversations: [], activeConversationId: null })).toEqual({
      ok: false,
      reason: 'quota',
    });
  });
});

describe('storageDriver', () => {
  it('usa memória quando o localStorage está indisponível', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    const store = createLocalStore();
    expect(store.persistent).toBe(false);
    store.setItem('k', 'v');
    expect(store.getItem('k')).toBe('v');
    spy.mockRestore();
  });

  it('detecta QuotaExceededError', () => {
    const store = createLocalStore();
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError');
    });
    expect(store.setItem('k', 'v')).toEqual({ ok: false, reason: 'quota' });
    spy.mockRestore();
  });
});

describe('preferenceStorage', () => {
  it('usa padrões quando não há preferências', () => {
    expect(loadPreferences(createLocalStore())).toEqual({
      profile: 'user',
      language: 'pt-BR',
      theme: 'system',
      fontScale: 0,
      highContrast: false,
    });
  });

  it('sanitiza valores inválidos', () => {
    localStorage.setItem(
      STORAGE_KEYS.preferences,
      JSON.stringify({
        profile: 'admin',
        language: 'fr',
        theme: 'neon',
        fontScale: 9,
        highContrast: 'sim',
      }),
    );
    expect(loadPreferences(createLocalStore())).toEqual({
      profile: 'user',
      language: 'pt-BR',
      theme: 'system',
      fontScale: 0,
      highContrast: false,
    });
  });

  it('migra preferências do protótipo', () => {
    localStorage.setItem(LEGACY_KEYS.profile, '"pro"');
    localStorage.setItem(LEGACY_KEYS.theme, '"dark"');
    localStorage.setItem(LEGACY_KEYS.font, '2');
    localStorage.setItem(LEGACY_KEYS.contrast, 'true');
    expect(loadPreferences(createLocalStore())).toEqual({
      profile: 'health-professional',
      language: 'pt-BR',
      theme: 'dark',
      fontScale: 2,
      highContrast: true,
    });
    expect(localStorage.getItem(LEGACY_KEYS.profile)).toBeNull();
  });

  it('lê o idioma salvo', () => {
    localStorage.setItem(STORAGE_KEYS.preferences, JSON.stringify({ language: 'en' }));
    expect(loadPreferences(createLocalStore()).language).toBe('en');
  });

  it('guarda o aceite do aviso de privacidade', () => {
    const store = createLocalStore();
    expect(loadPrivacyAck(store)).toBe(false);
    savePrivacyAck(store);
    expect(loadPrivacyAck(store)).toBe(true);
  });
});

describe('rastro do pipeline (debug)', () => {
  it('nunca é salvo no navegador', () => {
    const store = createLocalStore();
    const conv = newConversation('Teste');
    conv.messages.push({
      id: 'a1',
      role: 'assistant',
      content: 'Resposta',
      createdAt: conv.createdAt,
      status: 'complete',
      debug: { path: 'answer', reason: '', stagesMs: {}, generation: [], check: [], usage: [] },
    });
    saveConversations(store, { conversations: [conv], activeConversationId: conv.id });
    const raw = localStorage.getItem(STORAGE_KEYS.conversations) ?? '';
    expect(raw).toContain('Resposta');
    expect(raw).not.toContain('"debug"');
    const [loaded] = loadConversations(store).conversations;
    expect(loaded!.messages[0]!.content).toBe('Resposta');
    expect(loaded!.messages[0]!.debug).toBeUndefined();
  });
});

describe('trecho das fontes', () => {
  it('é salvo junto com a conversa', () => {
    const store = createLocalStore();
    const conv = newConversation('Teste');
    conv.messages.push({
      id: 'a1',
      role: 'assistant',
      content: 'Resposta',
      createdAt: conv.createdAt,
      status: 'complete',
      citations: [
        { id: 'interacoes/alcool-ghb', title: 'Álcool + GHB', excerpt: '### Riscos\n\nTexto.' },
      ],
    });
    saveConversations(store, { conversations: [conv], activeConversationId: conv.id });
    const [loaded] = loadConversations(store).conversations;
    expect(loaded!.messages[0]!.citations![0]!.excerpt).toBe('### Riscos\n\nTexto.');
  });
});
