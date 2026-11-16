import { render, screen } from '@testing-library/react';
import { parseDebug } from '../../services/chat/debug';
import type { PipelineDebug } from '../../types/chat';
import answerTrace from '../../test/fixtures/debug-answer.json';
import fixedTrace from '../../test/fixtures/debug-fixed.json';
import { ChecksExplain, TriageExplain } from './PipelineExplain';
import { explainChecks, explainRules, explainTriage } from './pipelineExplain';
import { messagesFor } from '../../i18n';

const answer = parseDebug(answerTrace)!;
const fixed = parseDebug(fixedTrace)!;

const chosen = (debug: PipelineDebug, group: string) =>
  explainTriage(debug)!
    .groups.find((g) => g.key === group)!
    .options.filter((o) => o.chosen)
    .map((o) => o.key);

function withGuardrail(patch: Partial<NonNullable<PipelineDebug['guardrail']>>): PipelineDebug {
  return { ...answer, guardrail: { ...answer.guardrail!, ...patch } };
}

describe('explainTriage', () => {
  it('mostra todas as opções e marca a escolhida', () => {
    const t = explainTriage(answer)!;
    expect(t.groups.map((g) => [g.key, g.options.length])).toEqual([
      ['urgency', 3],
      ['route', 5],
      ['deadline', 2],
    ]);
    expect(chosen(answer, 'urgency')).toEqual(['none']);
    expect(chosen(answer, 'route')).toEqual(['in_scope']);
    expect(t.notes).toEqual([]);
  });

  it('urgência: vale a mais grave e nunca é bloqueada', () => {
    const d = withGuardrail({
      route: 'injection',
      urgent: ['medical'],
      rulesUrgency: 'medical',
      classifierOutput: {
        ...answer.guardrail!.classifierOutput!,
        urgency: 'none',
        attention: true,
      },
    });
    expect(chosen(d, 'urgency')).toEqual(['medical']);
    expect(chosen(d, 'route')).toEqual(['injection']);
    expect(chosen(d, 'deadline')).toEqual(['yes']);
    const notes = explainTriage(d)!.notes.join(' ');
    expect(notes).toMatch(/vale a mais grave/);
    expect(notes).toMatch(/sempre segue/);
    expect(notes).toMatch(/urgência vem primeiro/);
  });

  it('classificador falhou: explica que seguiu como dentro do tema', () => {
    const notes = explainTriage(withGuardrail({ classifierOk: false }))!.notes;
    expect(notes[0]).toMatch(/não respondeu a tempo/);
  });
});

describe('explainChecks', () => {
  it('uma conferência por tentativa, com as perguntas do juiz em linguagem simples', () => {
    const [first, second] = explainChecks(answer);
    expect(first!.verdict).toBe('fail');
    const dose = first!.judge.find((l) => l.key === 'dose_not_in_sources')!;
    expect(dose.state).toBe('fail');
    expect(dose.label).toBe('Informa alguma dose ou quantidade que não está no material?');
    expect(dose.quotes?.[0]).not.toMatch(/\*\*/);
    expect(first!.grounding).toMatchObject({
      state: 'fail',
      note: '2 de 4 afirmações têm apoio.',
    });
    expect(second!.verdict).toBe('pass');
    expect(second!.judge.every((l) => l.state === 'ok')).toBe(true);
    expect(second!.grounding.note).toBe('Todas as 13 afirmações têm apoio.');
  });

  it('checagens em código: correções e contatos de emergência', () => {
    const d: PipelineDebug = {
      ...answer,
      guardrail: { ...answer.guardrail!, urgent: ['emotional'] },
      check: [{ ...answer.check[1]!, repairs: ['alert_inserted:emotional', 'html_stripped'] }],
    };
    const [r] = explainChecks(d);
    expect(r!.code.map((l) => `${l.key}:${l.state}`)).toEqual([
      'leak:ok',
      'citations:ok',
      'contacts:fixed',
      'format:fixed',
    ]);
    expect(r!.code[2]!.label).toMatch(/CVV 188/);
  });

  it('código reprovou: o juiz nem foi chamado', () => {
    const d: PipelineDebug = {
      ...answer,
      check: [
        {
          ...answer.check[0]!,
          judge: undefined,
          codeFailures: ['no_citations'],
          checklist: [],
          claimList: [],
        },
      ],
    };
    const [r] = explainChecks(d);
    expect(r!.code.find((l) => l.key === 'citations')!.state).toBe('fail');
    expect(r!.judge.every((l) => l.state === 'skipped')).toBe(true);
    expect(r!.judgeNote).toMatch(/nem foi chamado/);
  });

  it('resposta pronta: nada a conferir', () => {
    expect(explainChecks(fixed)).toEqual([]);
  });
});

describe('na tela', () => {
  it('a triagem pisca e depois acende a escolhida', async () => {
    render(<TriageExplain debug={answer} />);
    expect(screen.getByText('Fora do tema')).toBeInTheDocument();
    expect(await screen.findByText(/^Dentro do tema: /, {}, { timeout: 3000 })).toBeInTheDocument();
  });

  it('a conferência mostra "Sim" e a frase depois da animação', async () => {
    render(<ChecksExplain debug={answer} />);
    expect(screen.queryByText('Sim')).not.toBeInTheDocument();
    expect(await screen.findByText('Sim', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText(/O modelo reescreveu a resposta/)).toBeInTheDocument();
    expect(screen.getByText('Aprovada: pode ser mostrada à pessoa.')).toBeInTheDocument();
  });
});

describe('explainRules', () => {
  const catalog = [
    { urgency: 'medical', pattern: '\\bparou de respirar\\b', example: 'parou de respirar' },
    { urgency: 'medical', pattern: '\\bdesmai', example: 'desmaiou, desmaio' },
    { urgency: 'emotional', pattern: '\\bsuicid', example: 'suicídio, suicidar' },
  ];

  it('lista os sinais por grupo e diz quando nada casou', () => {
    const r = explainRules(withGuardrail({ rulesCatalog: catalog, rulesPattern: undefined }))!;
    expect(r.groups.map((g) => g.items.map((i) => i.example))).toEqual([
      ['parou de respirar', 'desmaiou, desmaio'],
      ['suicídio, suicidar'],
    ]);
    expect(r.matched).toBe(false);
    expect(r.result).toMatch(/não acharam nenhum sinal/);
  });

  it('destaca o sinal que casou', () => {
    const r = explainRules(
      withGuardrail({
        rulesCatalog: catalog,
        rulesPattern: catalog[1]!.pattern,
        rulesUrgency: 'medical',
      }),
    )!;
    expect(r.groups[0]!.items.map((i) => i.matched)).toEqual([false, true]);
    expect(r.result).toBe(
      'Nesta pergunta, as regras acharam "desmaiou, desmaio": emergência médica.',
    );
  });

  it('mostra as regras do idioma da tela e cita as dos outros idiomas', () => {
    const both = [
      ...catalog.map((r) => ({ ...r, language: 'pt-BR' })),
      { urgency: 'medical', pattern: '\\bunconscious\\b', example: 'unconscious', language: 'en' },
    ];
    const debug = withGuardrail({ rulesCatalog: both, rulesPattern: catalog[0]!.pattern });
    const en = explainRules(debug, messagesFor('en').pipeline, 'en')!;
    // A regra em português que casou continua visível, junto com as do inglês.
    expect(en.groups[0]!.items.map((i) => i.example)).toEqual(['parou de respirar', 'unconscious']);
    expect(en.otherLanguages).toMatch(/Portuguese/);
    expect(en.result).toBe(
      'In this question, the rules found "parou de respirar": medical emergency.',
    );
    const pt = explainRules(debug)!;
    expect(pt.groups[0]!.items.map((i) => i.example)).toEqual([
      'parou de respirar',
      'desmaiou, desmaio',
    ]);
    expect(pt.otherLanguages).toMatch(/inglês/);
  });

  it('sem catálogo (backend antigo): não mostra a lista', () => {
    expect(explainRules(withGuardrail({ rulesCatalog: [] }))).toBeNull();
  });

  it('na tela, a lista aparece dentro da triagem', async () => {
    render(
      <TriageExplain
        debug={withGuardrail({ rulesCatalog: catalog, rulesPattern: catalog[0]!.pattern })}
      />,
    );
    expect(screen.getByText('desmaiou, desmaio')).toBeInTheDocument();
    expect(
      await screen.findByText(/as regras acharam "parou de respirar"/, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
  });
});

describe('modelo do juiz', () => {
  it('vem de cada tentativa ou, em rastros antigos, das chamadas na ordem', () => {
    const judges = answer.usage.filter((u) => u.stage === 'judge').map((u) => u.model);
    expect(explainChecks(answer).map((r) => r.judgeModel)).toEqual(judges.slice(0, 2));
  });
});

describe('afirmação que só repete a pergunta', () => {
  it('não conta como fora do material', () => {
    const d: PipelineDebug = {
      ...answer,
      check: [
        {
          ...answer.check[1]!,
          claimList: [
            { claim: 'seu amigo passou mal após injetar uma substância', support: 'question' },
            { claim: 'misturar aumenta o risco', support: 'S1' },
          ],
        },
      ],
    };
    const [r] = explainChecks(d);
    expect(r!.grounding).toMatchObject({
      state: 'ok',
      note: 'Todas as 2 afirmações têm apoio (1 só repete o que a pessoa contou).',
    });
  });
});
