import { parseDebug } from './debug';
import { parseChatResponse } from './validation';
import answerTrace from '../../test/fixtures/debug-answer.json';
import fixedTrace from '../../test/fixtures/debug-fixed.json';

// Fixtures: real `debug` objects captured from the backend (APP_ENV=dev).

describe('parseDebug', () => {
  it('lê um rastro real com regeneração (snake_case → camelCase)', () => {
    const d = parseDebug(answerTrace)!;
    expect(d.path).toBe('answer');
    expect(d.guardrail?.route).toBe('in_scope');
    expect(d.guardrail?.searchQuery).toBe(answerTrace.guardrail.search_query);
    expect(d.retrieval?.hits).toHaveLength(8);
    expect(d.retrieval?.context[0]?.id).toBe(answerTrace.retrieval.context[0]!.id);
    expect(d.generation).toHaveLength(2);
    expect(d.check.map((c) => c.judge)).toEqual(['fail', 'pass']);
    expect(d.check[0]!.unsupported).toEqual(answerTrace.check[0]!.detail.unsupported);
    expect(d.usage.map((u) => u.stage)).toEqual([
      'classifier',
      'generation',
      'judge',
      'generation',
      'judge',
    ]);
    expect(d.stagesMs.generation).toBeGreaterThan(0);
    // Saídas de cada modelo, para o modo apresentação:
    expect(d.question).toBe(answerTrace.question);
    expect(d.guardrail?.classifierOutput?.route).toBe('in_scope');
    expect(d.retrieval?.context[0]?.text).toBeTruthy();
    expect(d.retrieval?.hits[0]?.ranks).toEqual(answerTrace.retrieval.hits[0]!.ranks);
    expect(d.generation[1]!.feedback.length).toBeGreaterThan(0);
    expect(d.generation[1]!.prompt[0]!.role).toBe('system');
    expect(d.check[0]!.checklist.some((a) => a.violation)).toBe(true);
    expect(d.check[0]!.claimList.some((c) => c.support === 'unsupported')).toBe(true);
  });

  it('lê o rastro de uma resposta fixa (sem busca nem geração)', () => {
    const d = parseDebug(fixedTrace)!;
    expect(d.path).toBe('fixed_reply');
    expect(d.retrieval).toBeUndefined();
    expect(d.generation).toEqual([]);
    expect(d.check).toEqual([]);
  });

  it('ignora lixo sem quebrar', () => {
    expect(parseDebug(undefined)).toBeUndefined();
    expect(parseDebug('x')).toBeUndefined();
    expect(parseDebug({ reason: 'sem path' })).toBeUndefined();
    const d = parseDebug({
      path: 'answer',
      stages_ms: { guardrail: 'lento', check: 5 },
      generation: ['lixo', { model: 3, tokens: 'x' }],
      check: [{ repairs: [1, 'html_stripped'], detail: { violations: [null, { rule: 'r' }] } }],
      retrieval: { best_similarity: 'alta' },
    })!;
    expect(d.stagesMs).toEqual({ check: 5 });
    expect(d.generation).toEqual([
      {
        model: '',
        safetyLevel: '',
        sourceIds: [],
        coverage: '',
        tokens: [0, 0],
        attempt: 2,
        content: '',
        feedback: [],
        prompt: [],
        ms: undefined,
      },
    ]);
    expect(d.check[0]!.repairs).toEqual(['html_stripped']);
    expect(d.check[0]!.violations).toEqual([{ rule: 'r', quote: '' }]);
    expect(d.retrieval).toBeUndefined();
  });
});

describe('parseChatResponse com debug', () => {
  const base = { messageId: 'm1', content: 'Texto', citations: [], safetyLevel: 'normal' };

  it('inclui o rastro quando o backend envia', () => {
    expect(parseChatResponse({ ...base, debug: answerTrace }).debug?.path).toBe('answer');
  });

  it('sem debug (produção), a resposta fica igual ao contrato', () => {
    expect(parseChatResponse(base)).toEqual(base);
    expect(parseChatResponse({ ...base, debug: 'inválido' })).toEqual(base);
  });
});
