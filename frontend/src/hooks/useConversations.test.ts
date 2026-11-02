import { conversationsReducer } from './useConversations';
import type { ConversationState } from '../services/storage/conversationStorage';
import type { Conversation } from '../types/chat';

const conv = (id: string, updatedAt = '2026-01-01T00:00:00.000Z'): Conversation => ({
  id,
  title: id,
  createdAt: updatedAt,
  updatedAt,
  messages: [],
});

const state = (
  activeConversationId: string | null,
  ...conversations: Conversation[]
): ConversationState => ({
  conversations,
  activeConversationId,
});

describe('conversationsReducer', () => {
  it('cria conversa e a torna ativa', () => {
    const next = conversationsReducer(state(null), { type: 'create', conversation: conv('a') });
    expect(next.activeConversationId).toBe('a');
    expect(next.conversations).toHaveLength(1);
  });

  it('renomeia com limpeza de espaços e limite de 60 caracteres', () => {
    const next = conversationsReducer(state('a', conv('a')), {
      type: 'rename',
      id: 'a',
      title: `  ${'x'.repeat(80)}  `,
    });
    expect(next.conversations[0]!.title).toHaveLength(60);
  });

  it('ignora renomeação vazia', () => {
    const s = state('a', conv('a'));
    expect(conversationsReducer(s, { type: 'rename', id: 'a', title: '   ' })).toBe(s);
  });

  it('excluir a conversa ativa volta ao estado de nova conversa', () => {
    const next = conversationsReducer(state('a', conv('a'), conv('b')), {
      type: 'delete',
      id: 'a',
    });
    expect(next.activeConversationId).toBeNull();
    expect(next.conversations.map((c) => c.id)).toEqual(['b']);
  });

  it('excluir outra conversa mantém a ativa', () => {
    const next = conversationsReducer(state('a', conv('a'), conv('b')), {
      type: 'delete',
      id: 'b',
    });
    expect(next.activeConversationId).toBe('a');
  });

  it('não seleciona conversa inexistente', () => {
    const s = state('a', conv('a'));
    expect(conversationsReducer(s, { type: 'select', id: 'zzz' })).toBe(s);
  });

  it('adicionar mensagens atualiza updatedAt', () => {
    const next = conversationsReducer(state('a', conv('a')), {
      type: 'append',
      conversationId: 'a',
      at: '2026-05-05T00:00:00.000Z',
      messages: [{ id: 'm', role: 'user', content: 'oi', createdAt: '2026-05-05T00:00:00.000Z' }],
    });
    expect(next.conversations[0]!.updatedAt).toBe('2026-05-05T00:00:00.000Z');
    expect(next.conversations[0]!.messages).toHaveLength(1);
  });
});
