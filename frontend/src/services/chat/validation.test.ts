import { parseChatResponse } from './validation';
import { buildHistory } from './history';
import type { Message } from '../../types/chat';

describe('parseChatResponse', () => {
  const base = { messageId: 'm1', content: 'Texto', citations: [], safetyLevel: 'normal' };

  it('aceita o contrato mínimo', () => {
    expect(parseChatResponse(base)).toEqual({ ...base });
  });

  it('exige safetyLevel válido', () => {
    expect(() => parseChatResponse({ ...base, safetyLevel: 'perigoso' })).toThrow();
  });

  it('remove URLs perigosas das citações e descarta citações inválidas', () => {
    const result = parseChatResponse({
      ...base,
      citations: [
        { id: 'a', title: 'Ok', url: 'javascript:alert(1)' },
        { id: 'b', title: 'Data', url: 'data:text/html,<script>' },
        { title: 'sem id' },
        'lixo',
      ],
    });
    expect(result.citations).toEqual([
      { id: 'a', title: 'Ok' },
      { id: 'b', title: 'Data' },
    ]);
  });

  it('filtra blocos desconhecidos e links inseguros', () => {
    const result = parseChatResponse({
      ...base,
      blocks: [
        { type: 'summary', text: 'Resumo' },
        { type: 'script', text: 'x' },
        { type: 'alert', level: 'urgent', title: 'Ligue 192', items: ['a'] },
        {
          type: 'links',
          items: [
            { label: 'Ruim', href: 'javascript:x' },
            { label: 'Bom', href: 'https://a.org' },
          ],
        },
      ],
    });
    expect(result.blocks).toEqual([
      { type: 'summary', text: 'Resumo' },
      { type: 'alert', level: 'urgent', title: 'Ligue 192', items: ['a'] },
      { type: 'links', items: [{ label: 'Bom', href: 'https://a.org/' }] },
    ]);
  });

  it('aceita ausência de fontes', () => {
    expect(parseChatResponse({ ...base, citations: undefined }).citations).toEqual([]);
  });
});

describe('buildHistory', () => {
  const msg = (
    role: 'user' | 'assistant',
    content: string,
    status?: Message['status'],
  ): Message => ({
    id: content,
    role,
    content,
    createdAt: '2026-01-01T00:00:00Z',
    status,
  });

  it('ignora respostas com erro, pendentes ou interrompidas', () => {
    const history = buildHistory([
      msg('user', 'p1'),
      msg('assistant', 'r1', 'complete'),
      msg('user', 'p2'),
      msg('assistant', 'falhou', 'error'),
      msg('user', 'p3'),
      msg('assistant', 'parcial', 'stopped'),
    ]);
    expect(history.map((h) => h.content)).toEqual(['p1', 'r1', 'p2', 'p3']);
  });

  it('limita a quantidade de mensagens e de caracteres', () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      msg(i % 2 ? 'assistant' : 'user', `m${i}`, 'complete'),
    );
    const limits = { maxMessages: 4, maxChars: 1000, maxAssistantChars: 1000 };
    expect(buildHistory(many, limits)).toHaveLength(4);
    const long = [msg('user', 'a'.repeat(600)), msg('assistant', 'b'.repeat(600), 'complete')];
    expect(buildHistory(long, { ...limits, maxMessages: 10 })).toEqual([
      { role: 'assistant', content: 'b'.repeat(600) },
    ]);
  });

  it('encurta respostas longas para manter as perguntas antigas no contexto', () => {
    // GHB, antidepressivo, álcool: 5 trocas com respostas longas cabem inteiras.
    const conversation = Array.from({ length: 10 }, (_, i) =>
      i % 2
        ? msg('assistant', `${i}${'r'.repeat(3000)}`, 'complete')
        : msg('user', i === 0 ? 'uso GHB nas festas' : `pergunta ${i}`),
    );
    const history = buildHistory(conversation);
    expect(history).toHaveLength(10);
    expect(history[0]).toEqual({ role: 'user', content: 'uso GHB nas festas' });
    expect(history[1]!.content).toHaveLength(1201);
    expect(history[1]!.content.endsWith('…')).toBe(true);
  });
});
