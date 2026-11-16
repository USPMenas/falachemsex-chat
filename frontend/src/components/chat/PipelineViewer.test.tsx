import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AssistantMessage } from './AssistantMessage';
import { describeSteps, timelineSegments } from './pipelineModel';
import { parseDebug } from '../../services/chat/debug';
import type { Message, SafetyLevel } from '../../types/chat';
import answerTrace from '../../test/fixtures/debug-answer.json';
import answerResponse from '../../test/fixtures/debug-answer-response.json';
import fixedTrace from '../../test/fixtures/debug-fixed.json';
import { I18nContext, messagesFor } from '../../i18n';

// debug-answer.json: real pipeline run where the first draft (planted, with a made-up dose)
// was rejected by the real judge and rewritten by the real model.

const regen = parseDebug(answerTrace)!;
const fixed = parseDebug(fixedTrace)!;

function message(debugRaw: unknown): Message {
  return {
    id: 'a1',
    role: 'assistant',
    content: answerResponse.content,
    profile: 'user',
    createdAt: '2026-11-03T00:00:00Z',
    status: 'complete',
    safetyLevel: answerResponse.safetyLevel as SafetyLevel,
    citations: [],
    debug: parseDebug(debugRaw),
  };
}

async function openViewer(debugRaw: unknown) {
  const user = userEvent.setup();
  render(
    <AssistantMessage
      message={message(debugRaw)}
      busy={false}
      onRetry={() => {}}
      onFeedback={() => {}}
      onCopied={() => {}}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Ver etapas' }));
  await user.click(screen.getByRole('button', { name: 'Modo apresentação' }));
  return {
    user,
    dialog: screen.getByRole('dialog', { name: 'Como esta resposta foi construída' }),
  };
}

const title = () => screen.getByRole('heading', { level: 3, name: /^\d\. / });

describe('pipelineModel', () => {
  it('descreve as etapas de uma resposta reescrita', () => {
    const steps = describeSteps(regen);
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done', 'done', 'done']);
    expect(steps[3]!.badge).toBe('2 tentativas');
    expect(steps[4]!.badge).toBe('1 reprovada');
  });

  it('marca a saída na triagem para resposta fixa', () => {
    expect(describeSteps(fixed).map((s) => s.state)).toEqual([
      'done',
      'exit',
      'skipped',
      'skipped',
      'skipped',
      'exit',
    ]);
  });

  it('linha do tempo: uma faixa por tentativa', () => {
    const labels = timelineSegments(regen).map((s) => s.label);
    // The planted first draft took 0 ms, so "Geração 1" has no width and is left out.
    expect(labels.slice(0, 2)).toEqual(['Triagem', 'Busca']);
    expect(labels).toEqual(expect.arrayContaining(['Verificação 1', 'Geração 2', 'Verificação 2']));
    expect(labels).not.toContain('Geração 1');
  });
});

describe('modo apresentação', () => {
  it('percorre as etapas com os botões e as setas, mostrando a saída de cada modelo', async () => {
    const { user, dialog } = await openViewer(answerTrace);
    const d = within(dialog);
    expect(d.getByRole('list', { name: 'Fluxo do pipeline' })).toBeInTheDocument();
    expect(d.getByRole('img', { name: /Geração 2/ })).toBeInTheDocument(); // linha do tempo

    // 0. Pergunta
    expect(title()).toHaveTextContent('0. Pergunta');
    expect(d.getByText(answerTrace.question)).toBeInTheDocument();

    // 1. Triagem: resposta crua do classificador
    await user.click(d.getByRole('button', { name: /Próxima/ }));
    expect(title()).toHaveTextContent('1. Triagem');
    expect(d.getByText('Resposta do modelo (JSON)')).toBeInTheDocument();

    // 2. Busca (pela seta do teclado): ranking e trechos enviados
    await user.keyboard('{ArrowRight}');
    expect(title()).toHaveTextContent('2. Busca');
    expect(d.getByText(answerTrace.retrieval.hits[0]!.id)).toBeInTheDocument();
    expect(d.getByText('Trechos enviados ao modelo')).toBeInTheDocument();

    // 3. Geração: o rascunho reprovado, o pedido de correção e a reescrita
    await user.keyboard('{ArrowRight}');
    expect(title()).toHaveTextContent('3. Geração');
    // The rejected draft, and the same sentence quoted back in the correction request.
    expect(d.getAllByText(/não passe de 1,5 ml de GHB/).length).toBeGreaterThanOrEqual(2);
    expect(d.getByText('Pedido de correção enviado ao modelo')).toBeInTheDocument();

    // 4. Verificação: checklist e afirmações
    await user.keyboard('{ArrowRight}');
    expect(title()).toHaveTextContent('4. Verificação');
    expect(d.getByText('Tentativa 1: reprovada')).toBeInTheDocument();
    expect(d.getByText('Tentativa 2: aprovada')).toBeInTheDocument();
    // Explicação em linguagem simples: a pergunta do juiz reprovada, com a frase.
    expect(d.getByRole('region', { name: 'Conferência da tentativa 1' })).toBeInTheDocument();
    // The answers light up after the short "thinking" animation.
    expect((await d.findAllByText('Sim', {}, { timeout: 3000 })).length).toBeGreaterThan(0);
    // The fixture predates the model per check: it still shows, read from the judge calls.
    const judge = answerTrace.usage.find((u) => u.stage === 'judge')!.model;
    expect(d.getAllByText(judge).length).toBeGreaterThanOrEqual(2);
    expect(d.getAllByText(new RegExp(`juiz: ${judge}`)).length).toBe(2);
    expect(d.getAllByText('sem apoio').length).toBeGreaterThan(0);

    // 5. Resposta: escada do nível de segurança
    await user.click(d.getByRole('button', { name: /5\. Resposta/ }));
    expect(title()).toHaveTextContent('5. Resposta');
    expect(d.getByRole('list', { name: 'Nível de segurança por etapa' })).toBeInTheDocument();
    expect(d.getByRole('button', { name: /Próxima/ })).toBeDisabled();
  });

  it('resposta fixa: etapas puladas e telas explicando por quê', async () => {
    const { user, dialog } = await openViewer(fixedTrace);
    const d = within(dialog);
    await user.click(d.getByRole('button', { name: /2\. Busca/ }));
    expect(d.getByText(/não houve busca/)).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: /4\. Verificação/ }));
    expect(d.getByText(/pré-escrito pela equipe/)).toBeInTheDocument();
  });

  it('fecha com Escape', async () => {
    const { user } = await openViewer(answerTrace);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('modo apresentação em inglês', () => {
  it('mostra o painel, o fluxo e as explicações no idioma escolhido', async () => {
    const user = userEvent.setup();
    render(
      <I18nContext.Provider value={messagesFor('en')}>
        <AssistantMessage
          message={message(answerTrace)}
          busy={false}
          onRetry={() => {}}
          onFeedback={() => {}}
          onCopied={() => {}}
        />
      </I18nContext.Provider>,
    );
    await user.click(screen.getByRole('button', { name: 'View steps' }));
    const panel = screen.getByRole('region', { name: 'Pipeline steps' });
    expect(within(panel).getByText(/Answer generated and approved/)).toBeInTheDocument();
    expect(within(panel).getByText('on topic')).toBeInTheDocument();
    expect(within(panel).getByText(/5 model calls/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Presentation mode' }));
    const d = within(screen.getByRole('dialog', { name: 'How this answer was built' }));
    expect(title()).toHaveTextContent('0. Question');
    await user.click(d.getByRole('button', { name: /Next/ }));
    expect(title()).toHaveTextContent('1. Triage');
    expect(d.getByText('Is it urgent?')).toBeInTheDocument();
    expect(d.getByText("The model's answer (JSON)".replace("'", '’'))).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: /4\. Check/ }));
    expect(d.getByText('Attempt 1: rejected')).toBeInTheDocument();
    expect(d.getByText('Attempt 2: approved')).toBeInTheDocument();
    expect(
      d.getAllByText('Does it give a dose or amount that isn’t in the material?').length,
    ).toBeGreaterThan(0);
  });
});
