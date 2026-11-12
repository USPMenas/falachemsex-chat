import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AssistantMessage } from './AssistantMessage';
import { parseDebug } from '../../services/chat/debug';
import type { Message } from '../../types/chat';
import answerTrace from '../../test/fixtures/debug-answer.json';
import fixedTrace from '../../test/fixtures/debug-fixed.json';

function message(debug?: unknown): Message {
  return {
    id: 'a1',
    role: 'assistant',
    content: 'Resposta.',
    profile: 'user',
    createdAt: '2026-11-03T00:00:00Z',
    status: 'complete',
    safetyLevel: 'attention',
    citations: [],
    debug: parseDebug(debug),
  };
}

function renderMessage(m: Message) {
  render(
    <AssistantMessage
      message={m}
      busy={false}
      onRetry={() => {}}
      onFeedback={() => {}}
      onCopied={() => {}}
    />,
  );
  return userEvent.setup();
}

describe('painel "Ver etapas"', () => {
  it('não aparece sem rastro (produção ou modo mock)', () => {
    renderMessage(message());
    expect(screen.queryByRole('button', { name: /ver etapas/i })).not.toBeInTheDocument();
  });

  it('mostra as quatro etapas de uma resposta regenerada', async () => {
    const user = renderMessage(message(answerTrace));
    const button = screen.getByRole('button', { name: 'Ver etapas' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');

    const panel = screen.getByRole('region', { name: 'Etapas do pipeline' });
    expect(within(panel).getByText(/Resposta gerada e aprovada/)).toBeInTheDocument();
    expect(within(panel).getByText('dentro do tema')).toBeInTheDocument();
    expect(within(panel).getByText(answerTrace.retrieval.hits[0]!.id)).toBeInTheDocument();
    expect(within(panel).getAllByText(/Tentativa 2/)).toHaveLength(2); // generation + check
    expect(within(panel).getByText('reprovada')).toBeInTheDocument();
    expect(within(panel).getByText('aprovada')).toBeInTheDocument();
    const claim = answerTrace.check[0]!.detail.unsupported[0]!;
    expect(within(panel).getByText(`“${claim}”`, { exact: false })).toBeInTheDocument();
    expect(within(panel).getByText(/5 chamadas a modelos/)).toBeInTheDocument();
    // Models: the classifier in the triage, the judge in each check.
    const judge = answerTrace.usage.find((u) => u.stage === 'judge')!.model;
    expect(within(panel).getByText('Classificador')).toBeInTheDocument();
    expect(within(panel).getAllByText('Juiz')).toHaveLength(2);
    expect(within(panel).getAllByText(judge).length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole('button', { name: 'Ocultar etapas' }));
    expect(screen.queryByRole('region', { name: 'Etapas do pipeline' })).not.toBeInTheDocument();
  });

  it('marca como não executadas as etapas puladas por uma resposta fixa', async () => {
    const user = renderMessage(message(fixedTrace));
    await user.click(screen.getByRole('button', { name: 'Ver etapas' }));
    const panel = screen.getByRole('region', { name: 'Etapas do pipeline' });
    expect(within(panel).getByText(/Resposta fixa/)).toBeInTheDocument();
    expect(within(panel).getAllByText('não executada')).toHaveLength(3);
    expect(within(panel).getByText('fora do tema')).toBeInTheDocument();
  });
});
