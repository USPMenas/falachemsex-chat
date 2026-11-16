import { MockChatService, detectMockTopic } from './mockChatService';
import { ChatServiceError } from './errors';
import type { ChatRequest } from '../../types/api';

const svc = new MockChatService({ latency: () => 0 });
const req = (message: string, profile: ChatRequest['profile'] = 'user'): ChatRequest => ({
  conversationId: 'c',
  message,
  profile,
  language: 'pt-BR',
  history: [],
});

describe('MockChatService', () => {
  it.each([
    ['Misturar álcool com GHB é perigoso?', 'ghb'],
    ['Quais são os sinais de uma overdose?', 'overdose'],
    ['Como funciona a prevenção combinada?', 'ist'],
    ['O que devo investigar no acolhimento de uma pessoa que relata chemsex?', 'acolhimento'],
    ['Como avaliar risco em uma pessoa que relata policonsumo?', 'acolhimento'],
    ['Quais combinações de substâncias oferecem maior risco?', 'combinacoes'],
    ['Como reduzir riscos em uma sessão?', 'reducao'],
    ['Quais sinais indicam encaminhamento imediato?', 'encaminhamento'],
    ['Qual a capital da França?', 'geral'],
  ])('"%s" → tópico %s', (text, topic) => {
    expect(detectMockTopic(text)).toBe(topic);
  });

  it('varia o vocabulário conforme o perfil, sem mudar o nível de segurança', async () => {
    const user = await svc.sendMessage(req('Misturar álcool com GHB é perigoso?'));
    const pro = await svc.sendMessage(
      req('Misturar álcool com GHB é perigoso?', 'health-professional'),
    );
    expect(user.content).toMatch(/Sim\. Misturar álcool com GHB/);
    expect(pro.content).toMatch(/depressão aditiva a sinérgica do SNC/);
    expect(user.safetyLevel).toBe(pro.safetyLevel);
  });

  it('marca as fontes simuladas como ilustrativas', async () => {
    const res = await svc.sendMessage(req('Como funciona a prevenção combinada?'));
    expect(res.citations.length).toBeGreaterThan(0);
    expect(res.citations.every((c) => c.illustrative)).toBe(true);
  });

  it('pergunta não reconhecida devolve orientação geral sem fontes', async () => {
    const res = await svc.sendMessage(req('Qual a capital da França?'));
    expect(res.content).toMatch(/Posso ajudar com informações/);
    expect(res.citations).toEqual([]);
  });

  it('situação possivelmente urgente recebe safetyLevel urgent e alerta no topo', async () => {
    const res = await svc.sendMessage(req('Meu amigo não está respondendo. O que faço?'));
    expect(res.safetyLevel).toBe('urgent');
    expect(res.blocks?.[0]).toMatchObject({ type: 'alert', level: 'urgent' });
  });

  it('simula erro quando solicitado', async () => {
    await expect(svc.sendMessage(req('simular erro'))).rejects.toBeInstanceOf(ChatServiceError);
  });

  it('pode ser cancelado', async () => {
    const slow = new MockChatService({ latency: () => 10_000 });
    const controller = new AbortController();
    const promise = slow.sendMessage(req('oi'), { signal: controller.signal });
    controller.abort();
    await expect(promise).rejects.toMatchObject({ kind: 'aborted' });
  });
});
