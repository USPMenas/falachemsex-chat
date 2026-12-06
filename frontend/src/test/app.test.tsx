import { act, screen, waitFor, within } from '@testing-library/react';
import { createControlledService, makeResponse, renderApp } from './renderApp';
import { ChatServiceError } from '../services/chat/errors';
import { STORAGE_KEYS, createLocalStore } from '../services/storage/storageDriver';
import { parseDebug } from '../services/chat/debug';
import answerTrace from './fixtures/debug-answer.json';

const input = () => screen.getByRole('textbox', { name: 'Sua mensagem' });
const conversationList = () => screen.getByRole('navigation', { name: 'Conversas' });

async function ask(user: ReturnType<typeof renderApp>['user'], text: string) {
  await user.type(input(), text);
  await user.keyboard('{Enter}');
}

describe('estado inicial', () => {
  it('mostra só o título e a descrição, sem sugestões', () => {
    renderApp();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Como podemos ajudar você?' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Encontre informações sobre chemsex/)).toBeInTheDocument();
    expect(screen.queryByText(/Sugestões para começar/)).not.toBeInTheDocument();
    expect(screen.getByText(/O FalaChemsex Chat pode cometer erros/)).toBeInTheDocument();
  });
});

describe('envio de mensagens', () => {
  it('cria uma conversa, gera o título e mostra a resposta', async () => {
    const { user } = renderApp();
    await ask(user, 'Misturar álcool com GHB é perigoso?');

    const list = within(conversationList());
    expect(
      await list.findByRole('button', { name: /^Misturar álcool com GHB é perigoso/ }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      screen.getByText('Misturar álcool com GHB é perigoso?', { selector: 'p' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Sim\. Misturar álcool com GHB aumenta muito o risco/),
    ).toBeInTheDocument();
    expect(screen.getByText('Linguagem: Público geral')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver fontes (3)' })).toBeInTheDocument();
    expect(input()).toHaveValue('');
  });

  it('Shift+Enter insere nova linha sem enviar', async () => {
    const { user } = renderApp();
    await user.type(input(), 'linha 1{Shift>}{Enter}{/Shift}linha 2');
    expect(input()).toHaveValue('linha 1\nlinha 2');
    expect(within(conversationList()).queryAllByRole('listitem')).toHaveLength(0);
  });

  it('bloqueia mensagens acima do limite com aviso acessível', async () => {
    const { user } = renderApp();
    await user.click(input());
    await user.paste('a'.repeat(2001));
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/passou do limite de 2000 caracteres/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar mensagem' })).toBeDisabled();
  });

  it('mostra os contatos de emergência imediatamente em mensagem possivelmente urgente', async () => {
    const { service } = createControlledService();
    const { user } = renderApp({ chatService: service });
    await ask(user, 'Meu amigo não está respondendo. O que faço?');
    // A resposta ainda não chegou, mas o painel já está visível.
    const panel = screen.getByRole('region', {
      name: /esta situação pode necessitar de atendimento imediato/,
    });
    expect(within(panel).getByRole('link', { name: /SAMU.*192/ })).toHaveAttribute(
      'href',
      'tel:192',
    );
    expect(within(panel).getByRole('link', { name: /CIATox/ })).toHaveAttribute(
      'href',
      'tel:08007226001',
    );
    expect(screen.getByText('Consultando a base de conhecimento…')).toBeInTheDocument();
  });

  // One emergency card per exchange: the immediate panel covers the wait, then the answer's own.
  const PANEL = { name: /esta situação pode necessitar de atendimento imediato/ };
  const urgentNotes = () => screen.queryAllByRole('note', { name: 'Urgência' });
  const reply = (content: string, safetyLevel: 'normal' | 'urgent') => ({
    messageId: 'm1',
    content,
    citations: [],
    safetyLevel,
  });

  it('resposta urgente com alerta próprio: só o alerta da resposta', async () => {
    const { service, calls } = createControlledService();
    const { user } = renderApp({ chatService: service });
    await ask(user, 'Meu amigo não está respondendo. O que faço?');
    expect(screen.getByRole('region', PANEL)).toBeInTheDocument();
    await act(async () =>
      calls[0]!.resolve(
        reply('> [!CAUTION]\n> **Ligue 192 (SAMU) agora.**\n\nFique com a pessoa.', 'urgent'),
      ),
    );
    await screen.findByRole('button', { name: 'Copiar resposta' });
    expect(screen.queryByRole('region', PANEL)).not.toBeInTheDocument();
    expect(urgentNotes()).toHaveLength(1);
  });

  it('resposta urgente sem alerta próprio: só o alerta padrão', async () => {
    const { service, calls } = createControlledService();
    const { user } = renderApp({ chatService: service });
    await ask(user, 'Meu amigo não está respondendo. O que faço?');
    await act(async () => calls[0]!.resolve(reply('Ligue 192 e fique com a pessoa.', 'urgent')));
    await screen.findByRole('button', { name: 'Copiar resposta' });
    expect(screen.queryByRole('region', PANEL)).not.toBeInTheDocument();
    expect(urgentNotes()).toHaveLength(1);
  });

  it('servidor diz que não é urgente: o painel imediato continua, sem alerta extra', async () => {
    const { service, calls } = createControlledService();
    const { user } = renderApp({ chatService: service });
    await ask(user, 'Meu amigo não está respondendo. O que faço?');
    await act(async () => calls[0]!.resolve(reply('Uma resposta comum.', 'normal')));
    await screen.findByRole('button', { name: 'Copiar resposta' });
    expect(screen.getByRole('region', PANEL)).toBeInTheDocument();
    expect(urgentNotes()).toHaveLength(0);
  });

  it('erro na resposta: o painel imediato continua', async () => {
    const { service, calls } = createControlledService();
    const { user } = renderApp({ chatService: service });
    await ask(user, 'Meu amigo não está respondendo. O que faço?');
    await act(async () => calls[0]!.reject(new Error('rede')));
    await screen.findByText('Não foi possível responder agora', { exact: false });
    expect(screen.getByRole('region', PANEL)).toBeInTheDocument();
  });
});

describe('interrupção, erro e nova tentativa', () => {
  it('interrompe a resposta em andamento', async () => {
    const { service, calls } = createControlledService();
    const { user } = renderApp({ chatService: service });
    await ask(user, 'Como funciona a prevenção combinada?');
    expect(calls).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Interromper resposta' }));
    expect(calls[0]!.signal?.aborted).toBe(true);
    expect(
      screen.getByText(/Resposta interrompida\. Você pode perguntar novamente/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar mensagem' })).toBeInTheDocument();
  });

  it('mostra erro amigável e permite tentar novamente', async () => {
    const { service, calls } = createControlledService();
    const { user } = renderApp({ chatService: service });
    await ask(user, 'Pergunta qualquer');
    await act(async () => calls[0]!.reject(new ChatServiceError('server')));

    expect(await screen.findByText('Não foi possível responder agora')).toBeInTheDocument();
    expect(
      screen.getByText(/Estamos com uma dificuldade técnica neste momento/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(calls).toHaveLength(2);
    expect(calls[1]!.request.message).toBe('Pergunta qualquer');
    await act(async () => calls[1]!.resolve(makeResponse('Resposta **recuperada**.')));
    expect(await screen.findByText('recuperada')).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível responder agora')).not.toBeInTheDocument();
  });
});

describe('perfil', () => {
  it('navega pelo seletor com o teclado e persiste a escolha', async () => {
    const { user } = renderApp();
    const user1 = screen.getByRole('radio', { name: /Público geral/ });
    const pro = screen.getByRole('radio', { name: /Profissional da saúde/ });
    expect(user1).toHaveAttribute('aria-checked', 'true');
    expect(pro).toHaveAttribute('tabindex', '-1');

    user1.focus();
    await user.keyboard('{ArrowRight}');
    expect(pro).toHaveAttribute('aria-checked', 'true');
    expect(pro).toHaveFocus();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.preferences)!).profile).toBe(
      'health-professional',
    );

    await user.keyboard('{Home}');
    expect(user1).toHaveAttribute('aria-checked', 'true');
  });

  it('esconde o seletor depois da primeira pergunta e mantém o perfil da conversa', async () => {
    const { user } = renderApp();
    await user.click(screen.getByRole('radio', { name: /Profissional da saúde/ }));
    await ask(user, 'Misturar álcool com GHB é perigoso?');
    expect(await screen.findByText('Linguagem: Profissional da saúde')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();

    // Numa conversa nova o seletor volta; trocar o perfil ali não altera a conversa anterior.
    await user.click(screen.getByRole('button', { name: 'Nova conversa' }));
    await user.click(screen.getByRole('radio', { name: /Público geral/ }));
    await user.click(
      within(conversationList()).getByRole('button', { name: /^Misturar álcool com GHB/ }),
    );
    await ask(user, 'E com benzodiazepínicos?');
    await waitFor(() =>
      expect(screen.getAllByText('Linguagem: Profissional da saúde')).toHaveLength(2),
    );
    expect(screen.queryByText('Linguagem: Público geral')).not.toBeInTheDocument();
  });
});

describe('gerenciamento de conversas', () => {
  it('renomeia uma conversa pelo menu', async () => {
    const { user } = renderApp();
    await ask(user, 'Como reduzir riscos em uma sessão?');
    await user.click(await screen.findByRole('button', { name: /Opções da conversa/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Renomear' }));
    const field = screen.getByRole('textbox', { name: 'Novo nome da conversa' });
    await user.clear(field);
    await user.type(field, 'Minha sessão{Enter}');
    expect(
      within(conversationList()).getByRole('button', { name: /^Minha sessão/ }),
    ).toBeInTheDocument();
  });

  it('exclui uma conversa após confirmação', async () => {
    const { user } = renderApp();
    await ask(user, 'Como reduzir riscos em uma sessão?');
    await user.click(await screen.findByRole('button', { name: /Opções da conversa/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Excluir' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Excluir esta conversa?' });
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    expect(
      within(conversationList()).getByText(/Nenhuma conversa salva ainda/),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Como podemos ajudar você?' })).toBeInTheDocument();
  });

  it('apaga todas as conversas somente após confirmar', async () => {
    const { user } = renderApp();
    await ask(user, 'Primeira pergunta');
    await screen.findByText(/Posso ajudar com informações/);
    await user.click(screen.getByRole('button', { name: 'Nova conversa' }));
    await ask(user, 'Segunda pergunta');
    await screen.findAllByText(/Posso ajudar com informações/);
    expect(within(conversationList()).getAllByRole('listitem')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Apagar todas as conversas' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(within(conversationList()).getAllByRole('listitem')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Apagar todas as conversas' }));
    await user.click(screen.getByRole('button', { name: 'Apagar tudo' }));
    expect(within(conversationList()).queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Apagar todas as conversas' })).toBeDisabled();
  });

  it('restaura conversas, conversa ativa e preferências após recarregar', async () => {
    const first = renderApp();
    await ask(first.user, 'Como funciona a prevenção combinada?');
    await screen.findByText(/Prevenção combinada é usar mais de uma estratégia/);
    await first.user.click(screen.getByRole('button', { name: 'Ativar tema escuro' }));
    first.unmount();

    renderApp();
    expect(
      within(conversationList()).getByRole('button', {
        name: /^Como funciona a prevenção combinada/,
      }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      screen.getByText(/Prevenção combinada é usar mais de uma estratégia/),
    ).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});

describe('tema e acessibilidade', () => {
  it('alterna o tema e persiste', async () => {
    const { user } = renderApp();
    expect(document.documentElement.dataset.theme).toBe('light');
    await user.click(screen.getByRole('button', { name: 'Ativar tema escuro' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Ativar tema claro' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.preferences)!).theme).toBe('dark');
  });

  it('ajusta tamanho do texto e alto contraste pelo menu Aa', async () => {
    const { user } = renderApp();
    await user.click(screen.getByRole('button', { name: /Acessibilidade/ }));
    await user.click(screen.getByRole('button', { name: 'Aumentar texto' }));
    expect(document.documentElement.dataset.font).toBe('1');
    const contrast = screen.getByRole('switch', { name: 'Alto contraste' });
    await user.click(contrast);
    expect(contrast).toHaveAttribute('aria-checked', 'true');
    expect(document.documentElement.dataset.contrast).toBe('high');

    await user.click(screen.getByRole('button', { name: 'Restaurar padrão' }));
    expect(document.documentElement.dataset.font).toBe('0');
    expect(document.documentElement.dataset.contrast).toBe('normal');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('switch', { name: 'Alto contraste' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Acessibilidade/ })).toHaveFocus();
  });
});

describe('diálogos', () => {
  it('abre o diálogo de urgência com contatos e devolve o foco ao fechar', async () => {
    const { user } = renderApp();
    const trigger = screen.getByRole('button', { name: 'Preciso de ajuda urgente' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Precisa de ajuda agora?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText(/Ligue imediatamente para o SAMU \(192\)/)).toBeInTheDocument();
    for (const [name, tel] of [
      [/SAMU/, 'tel:192'],
      [/Polícia Militar/, 'tel:190'],
      [/Bombeiros/, 'tel:193'],
      [/CIATox/, 'tel:08007226001'],
      [/CVV/, 'tel:188'],
      [/Direitos Humanos/, 'tel:100'],
      [/Atendimento à Mulher/, 'tel:180'],
    ] as const) {
      expect(within(dialog).getByRole('link', { name })).toHaveAttribute('href', tel);
    }
    expect(within(dialog).getByRole('button', { name: 'Fechar' })).toHaveFocus();

    // Focus trap: Shift+Tab a partir do primeiro elemento vai para o último.
    await user.tab({ shift: true });
    expect(within(dialog).getByRole('link', { name: /Atendimento à Mulher/ })).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('aviso de primeira visita abre o diálogo de privacidade e não volta depois do aceite', async () => {
    const { user, unmount } = renderApp();
    const notice = screen.getByRole('region', { name: 'Aviso de privacidade' });
    await user.click(within(notice).getByRole('button', { name: 'Saiba mais' }));
    const dialog = screen.getByRole('dialog', { name: 'Privacidade e anonimato' });
    expect(within(dialog).getByText('Não é necessário criar conta.')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/nenhuma pergunta é enviada a um servidor/),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Entendi' }));
    expect(screen.queryByRole('region', { name: 'Aviso de privacidade' })).not.toBeInTheDocument();

    unmount();
    renderApp();
    expect(screen.queryByRole('region', { name: 'Aviso de privacidade' })).not.toBeInTheDocument();
  });

  it('abre o guia de uso pelo botão de ajuda e leva à privacidade', async () => {
    const { user } = renderApp();
    const trigger = screen.getByRole('button', { name: 'Como usar o FalaChemsex Chat' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Como usar o FalaChemsex Chat' });
    expect(
      within(dialog).getByText(/não substitui avaliação ou atendimento profissional/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Público geral:/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Privacidade' }));
    expect(screen.getByRole('dialog', { name: 'Privacidade e anonimato' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
  });

  it('abre a privacidade pela barra lateral', async () => {
    const { user } = renderApp();
    await user.click(screen.getByRole('button', { name: 'Privacidade e anonimato' }));
    expect(screen.getByRole('dialog', { name: 'Privacidade e anonimato' })).toBeInTheDocument();
  });

  it('nota de esclarecimento abre na primeira visita, não volta depois de lida e reabre pela barra lateral', async () => {
    const { user, unmount, store } = renderApp({ showDisclaimer: true });
    const dialog = screen.getByRole('dialog', { name: 'Nota de esclarecimento' });
    expect(within(dialog).getByText(/caráter exclusivamente educativo/)).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: '192' })).toHaveAttribute('href', 'tel:192');
    expect(within(dialog).getByRole('link', { name: '188' })).toHaveAttribute('href', 'tel:188');
    expect(
      within(dialog).getByRole('link', { name: /Ler a Portaria nº 1\.028\/2005/ }),
    ).toHaveAttribute(
      'href',
      'https://bvsms.saude.gov.br/bvs/saudelegis/gm/2005/prt1028_01_07_2005.html',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Li e entendi' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    unmount();
    const second = renderApp({ store, showDisclaimer: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await second.user.click(screen.getByRole('button', { name: 'Nota de esclarecimento' }));
    expect(screen.getByRole('dialog', { name: 'Nota de esclarecimento' })).toBeInTheDocument();
  });

  it('nota de esclarecimento volta a abrir quando o texto muda de versão', () => {
    const store = createLocalStore();
    store.setItem(
      STORAGE_KEYS.disclaimerAck,
      JSON.stringify({ version: 'versao-antiga', acknowledgedAt: '2026-01-01T00:00:00.000Z' }),
    );
    renderApp({ store, showDisclaimer: true });
    expect(screen.getByRole('dialog', { name: 'Nota de esclarecimento' })).toBeInTheDocument();
  });
});

describe('cópia', () => {
  it('copia a resposta e confirma', async () => {
    const { user } = renderApp();
    await ask(user, 'Misturar álcool com GHB é perigoso?');
    await user.click(await screen.findByRole('button', { name: 'Copiar resposta' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Copiado' })).toBeInTheDocument(),
    );
    await expect(navigator.clipboard.readText()).resolves.toContain(
      'Urgência: ligue 192 (SAMU) se a pessoa',
    );
  });
});

describe('idioma', () => {
  it('começa em português e troca toda a interface para inglês', async () => {
    const { user } = renderApp();
    expect(document.documentElement.lang).toBe('pt-BR');
    await user.click(screen.getByRole('button', { name: /^Idioma: Português \(Brasil\)/ }));
    await user.click(screen.getByRole('button', { name: 'English' }));

    expect(document.documentElement.lang).toBe('en');
    expect(
      screen.getByRole('heading', { level: 1, name: 'How can we help you?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Your message' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I need urgent help' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'General public' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Language changed to English.');
    // O foco volta ao botão de idioma, que agora mostra o idioma novo.
    expect(screen.getByRole('button', { name: /^Language: English/ })).toHaveFocus();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.preferences)!).language).toBe('en');
  });

  it('envia o idioma escolhido em cada pergunta, inclusive em "Tentar novamente"', async () => {
    const { service, calls } = createControlledService();
    const { user } = renderApp({ chatService: service });
    await ask(user, 'oi');
    expect(calls[0]!.request.language).toBe('pt-BR');
    act(() => calls[0]!.resolve(makeResponse('Olá!')));
    await screen.findByText('Olá!');

    await user.click(screen.getByRole('button', { name: /^Idioma/ }));
    await user.click(screen.getByRole('button', { name: 'English' }));
    await user.type(screen.getByRole('textbox', { name: 'Your message' }), 'hi again');
    await user.keyboard('{Enter}');
    expect(calls[1]!.request.language).toBe('en');
    act(() => calls[1]!.reject(new ChatServiceError('server')));
    expect(
      await screen.findByText(
        'We’re having a technical problem right now. Please try again in a moment.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(calls[2]!.request.language).toBe('en');
  });

  it('mantém o idioma depois de recarregar', async () => {
    const first = renderApp();
    await first.user.click(screen.getByRole('button', { name: /^Idioma/ }));
    await first.user.click(screen.getByRole('button', { name: 'English' }));
    first.unmount();

    renderApp();
    expect(
      screen.getByRole('heading', { level: 1, name: 'How can we help you?' }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
  });

  it('mostra os contatos de emergência em inglês para uma urgência escrita em inglês', async () => {
    const { service } = createControlledService();
    const { user } = renderApp({ chatService: service });
    await user.click(screen.getByRole('button', { name: /^Idioma/ }));
    await user.click(screen.getByRole('button', { name: 'English' }));
    await user.type(screen.getByRole('textbox', { name: 'Your message' }), "he's not breathing");
    await user.keyboard('{Enter}');
    expect(
      screen.getByRole('heading', { name: 'Attention: this situation may need immediate care' }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /SAMU, Medical emergencies.*\(ambulance\): call 192/ })
        .length,
    ).toBeGreaterThan(0);
  });
});

describe('rastro do pipeline (modo dev)', () => {
  const debug = parseDebug(answerTrace)!;

  it('"Ver etapas" continua depois de recarregar, sem ir para o histórico', async () => {
    const { service, calls } = createControlledService();
    const first = renderApp({ chatService: service });
    await ask(first.user, 'Misturar álcool com GHB é perigoso?');
    act(() => calls[0]!.resolve(makeResponse('Resposta com rastro.', { debug })));
    await screen.findByText('Resposta com rastro.');
    expect(screen.getByRole('button', { name: 'Ver etapas' })).toBeInTheDocument();
    first.unmount();

    // O histórico (localStorage) não leva o rastro; a aba (sessionStorage) leva.
    expect(localStorage.getItem(STORAGE_KEYS.conversations)).not.toContain('stagesMs');
    expect(sessionStorage.getItem(STORAGE_KEYS.debugTraces)).toContain('stagesMs');

    const second = renderApp({ chatService: service });
    expect(screen.getByText('Resposta com rastro.')).toBeInTheDocument();
    await second.user.click(screen.getByRole('button', { name: 'Ver etapas' }));
    expect(screen.getByRole('region', { name: 'Etapas do pipeline' })).toBeInTheDocument();
  });

  it('apagar as conversas apaga também os rastros', async () => {
    const { service, calls } = createControlledService();
    const { user } = renderApp({ chatService: service });
    await ask(user, 'oi');
    act(() => calls[0]!.resolve(makeResponse('Olá!', { debug })));
    await screen.findByText('Olá!');
    expect(sessionStorage.getItem(STORAGE_KEYS.debugTraces)).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Apagar todas as conversas' }));
    await user.click(screen.getByRole('button', { name: 'Apagar tudo' }));
    expect(sessionStorage.getItem(STORAGE_KEYS.debugTraces)).toBeNull();
  });
});

describe('espanhol', () => {
  it('troca a interface para espanhol e envia o idioma', async () => {
    const { service, calls } = createControlledService();
    const { user } = renderApp({ chatService: service });
    await user.click(screen.getByRole('button', { name: /^Idioma/ }));
    await user.click(screen.getByRole('button', { name: 'Español' }));
    expect(document.documentElement.lang).toBe('es');
    expect(
      screen.getByRole('heading', { level: 1, name: '¿Cómo podemos ayudarte?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Público general' })).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Tu mensaje' }), 'mi amigo no despierta');
    await user.keyboard('{Enter}');
    expect(calls[0]!.request.language).toBe('es');
    expect(
      screen.getByRole('heading', {
        name: 'Atención: esta situación puede necesitar atención inmediata',
      }),
    ).toBeInTheDocument();
  });
});
