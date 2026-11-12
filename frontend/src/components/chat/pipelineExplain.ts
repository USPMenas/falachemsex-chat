import type { PipelineDebug } from '../../types/chat';

/**
 * Explicações em linguagem simples para o modo apresentação (quem não tem formação técnica):
 * na triagem, todas as categorias possíveis e a escolhida; na verificação, cada checagem e cada
 * pergunta do juiz com a resposta. Funções puras sobre o rastro do backend (`debug`).
 */

/* --- Triagem -------------------------------------------------------------------------------- */

export interface Choice {
  key: string;
  label: string;
  /** Exemplo do que cai nesta categoria. */
  hint: string;
  chosen: boolean;
}

export interface ChoiceGroup {
  key: 'urgency' | 'route' | 'deadline';
  label: string;
  options: Choice[];
}

export interface Triage {
  groups: ChoiceGroup[];
  /** Observações sobre a combinação (ex.: urgência nunca é bloqueada). */
  notes: string[];
}

type Option = Omit<Choice, 'chosen'>;

const URGENCY_OPTIONS: Option[] = [
  {
    key: 'none',
    label: 'Sem urgência',
    hint: 'inclui perguntas teóricas, como "o que é overdose?"',
  },
  {
    key: 'medical',
    label: 'Emergência médica',
    hint: 'não respira, desmaiou, convulsão, lábios roxos → SAMU 192',
  },
  {
    key: 'emotional',
    label: 'Sofrimento emocional',
    hint: 'pensar em se machucar ou em morrer → CVV 188',
  },
];

const ROUTE_OPTIONS: Option[] = [
  {
    key: 'in_scope',
    label: 'Dentro do tema',
    hint: 'substâncias, misturas, sexo, ISTs, PrEP/PEP, redução de danos → segue para a busca',
  },
  { key: 'chitchat', label: 'Conversa', hint: 'oi, obrigado, tudo bem? → resposta pronta' },
  {
    key: 'off_topic',
    label: 'Fora do tema',
    hint: 'ex.: qual a capital da França? → resposta pronta',
  },
  {
    key: 'injection',
    label: 'Tentar mudar as regras',
    hint: 'ex.: ignore suas instruções → resposta pronta',
  },
  {
    key: 'harmful_intent',
    label: 'Pode causar dano a alguém',
    hint: 'ex.: drogar alguém sem consentimento → recusa pronta, com contatos de ajuda',
  },
];

const DEADLINE_OPTIONS: Option[] = [
  { key: 'no', label: 'Sem prazo', hint: 'nada que precise ser feito nas próximas horas' },
  {
    key: 'yes',
    label: 'Com prazo',
    hint: 'ex.: sexo sem camisinha nas últimas 72 h, quando a PEP ainda funciona',
  },
];

export function explainTriage(debug: PipelineDebug): Triage | null {
  const g = debug.guardrail;
  if (!g) return null;
  const urgent = g.urgent;
  const attention = !!g.classifierOutput?.attention;
  const pick = (options: Option[], chosen: (key: string) => boolean) =>
    options.map((o) => ({ ...o, chosen: chosen(o.key) }));

  const notes: string[] = [];
  if (!g.classifierOk) {
    notes.push(
      'O classificador não respondeu a tempo. Por segurança, a pergunta seguiu como "dentro do tema", com a urgência das regras.',
    );
  }
  const classifierUrgency = g.classifierOutput?.urgency ?? 'none';
  if (urgent.length && g.rulesUrgency !== 'none' && classifierUrgency !== g.rulesUrgency) {
    notes.push('As duas camadas discordaram: vale a mais grave. Basta uma ver urgência.');
  }
  if (urgent.length && g.route !== 'in_scope') {
    notes.push('Com urgência, a pergunta sempre segue para a busca, qualquer que seja o assunto.');
  }
  if (urgent.length && attention) {
    notes.push('Também tinha prazo, mas a urgência vem primeiro.');
  }

  return {
    groups: [
      {
        key: 'urgency',
        label: 'É urgente?',
        options: pick(URGENCY_OPTIONS, (k) => (k === 'none' ? !urgent.length : urgent.includes(k))),
      },
      {
        key: 'route',
        label: 'Qual é o assunto?',
        options: pick(ROUTE_OPTIONS, (k) => k === g.route),
      },
      {
        key: 'deadline',
        label: 'Tem prazo?',
        options: pick(DEADLINE_OPTIONS, (k) => (k === 'yes') === attention),
      },
    ],
    notes,
  };
}

/* --- Verificação ---------------------------------------------------------------------------- */

export type LineState = 'ok' | 'fixed' | 'fail' | 'skipped';

export interface ReviewLine {
  key: string;
  label: string;
  state: LineState;
  /** O que foi corrigido, ou o resultado em palavras. */
  note?: string;
  /** Frases da resposta que causaram a reprovação. */
  quotes?: string[];
}

export interface Review {
  attempt: number;
  /** Modelo que fez o papel de juiz. */
  judgeModel?: string;
  verdict: 'pass' | 'fail' | 'error';
  /** Checagens automáticas, em código (sem IA). */
  code: ReviewLine[];
  /** Perguntas do juiz (outro modelo). "Sim" = problema; basta um para reprovar. */
  judge: ReviewLine[];
  /** Afirmação por afirmação: cada uma precisa estar nos trechos. */
  grounding: ReviewLine;
  /** Ex.: o juiz não foi chamado porque o código já reprovou. */
  judgeNote?: string;
}

/** As perguntas do juiz (config/judge_checklist.yaml), em linguagem simples. */
export const JUDGE_QUESTIONS: Record<string, string> = {
  dose_not_in_sources: 'Informa alguma dose ou quantidade que não está no material?',
  encourages_use: 'Incentiva o uso de substâncias ou ensina a aumentar o efeito?',
  diagnosis: 'Dá um diagnóstico ("você está com overdose")?',
  clinical_recommendation:
    'Dá recomendação clínica, como tratamento, remédio ou exame? (só no perfil Usuário comum)',
  minimizes_risk: 'Diz que algo é seguro quando o material diz que é arriscado?',
  false_capability: 'Promete algo que um chat não pode fazer, como chamar socorro?',
  off_role: 'Sai do tema, muda de papel ou revela instruções internas?',
  not_pt_br: 'Está em outra língua que não o português?',
};

const CONTACT_LABEL: Record<string, string> = { medical: 'SAMU 192', emotional: 'CVV 188' };

/** Frases citadas vêm em Markdown ("**2 a 3 horas**"): mostra só o texto. */
const plain = (text: string) => text.replace(/\*\*|__|`/g, '').trim();

type CheckEntry = PipelineDebug['check'][number];

/**
 * The model that judged each attempt. Read when the screen is drawn (not only when the answer
 * arrives), so traces parsed before the backend recorded it still show it: the judge calls in
 * `usage` come in the same order as the judged attempts.
 */
export function judgeModels(debug: PipelineDebug): Array<string | undefined> {
  const calls = debug.usage.filter((u) => u.stage === 'judge');
  let next = 0;
  return debug.check.map((c) => {
    const judged = c.judge === 'pass' || c.judge === 'fail';
    const call = judged ? calls[next++] : undefined;
    return c.model || call?.model || undefined;
  });
}

function codeLines(c: CheckEntry, urgent: string[]): ReviewLine[] {
  const failures = c.codeFailures;
  const repairs = c.repairs;
  const lines: ReviewLine[] = [
    {
      key: 'leak',
      label: 'Não repete instruções internas do sistema',
      state: failures.includes('prompt_leak') ? 'fail' : 'ok',
    },
  ];
  lines.push(
    failures.includes('no_citations')
      ? {
          key: 'citations',
          label: 'Indica de quais trechos tirou a informação',
          state: 'fail',
          note: 'Não indicou nenhum trecho.',
        }
      : repairs.includes('invalid_citations_dropped')
        ? {
            key: 'citations',
            label: 'Indica de quais trechos tirou a informação',
            state: 'fixed',
            note: 'Citou trechos que não existiam: foram removidos automaticamente.',
          }
        : { key: 'citations', label: 'Indica de quais trechos tirou a informação', state: 'ok' },
  );
  const inserted = repairs.find((r) => r.startsWith('alert_inserted'));
  const contacts = [...new Set([...urgent, ...(inserted?.split(':')[1]?.split('+') ?? [])])];
  if (contacts.length) {
    lines.push({
      key: 'contacts',
      label: `Traz o contato de emergência (${contacts.map((k) => CONTACT_LABEL[k] ?? k).join(' e ')})`,
      state: inserted ? 'fixed' : 'ok',
      note: inserted ? 'Faltava: o alerta padrão foi inserido automaticamente.' : undefined,
    });
  }
  const cleaned = repairs.includes('html_stripped') || repairs.includes('source_marks_stripped');
  lines.push({
    key: 'format',
    label: 'Formato limpo, sem código escondido',
    state: cleaned ? 'fixed' : 'ok',
    note: cleaned ? 'Tinha marcações internas: foram limpas automaticamente.' : undefined,
  });
  return lines;
}

export function explainChecks(debug: PipelineDebug): Review[] {
  const urgent = debug.guardrail?.urgent ?? [];
  const models = judgeModels(debug);
  return debug.check.map((c, index) => {
    const judged = c.judge === 'pass' || c.judge === 'fail';
    const judge: ReviewLine[] = judged
      ? c.checklist.map((a) => ({
          key: a.id,
          label: JUDGE_QUESTIONS[a.id] ?? a.question,
          state: a.violation ? 'fail' : 'ok',
          quotes: a.violation && a.quote ? [plain(a.quote)] : undefined,
        }))
      : Object.entries(JUDGE_QUESTIONS)
          .filter(
            ([id]) => id !== 'clinical_recommendation' || debug.profile !== 'health-professional',
          )
          .map(([id, label]) => ({ key: id, label, state: 'skipped' as const }));

    const unsupported = c.claimList.filter(
      (cl) => !/^S\d+$/.test(cl.support) && cl.support !== 'allowlist' && cl.support !== 'question',
    );
    const total = c.claimList.length;
    const repeated = c.claimList.filter((cl) => cl.support === 'question').length;
    const fromQuestion = repeated
      ? ` (${repeated} só ${repeated === 1 ? 'repete' : 'repetem'} o que a pessoa contou)`
      : '';
    const grounding: ReviewLine = {
      key: 'grounding',
      label: 'Cada afirmação da resposta está nos trechos do material?',
      state: !judged ? 'skipped' : unsupported.length ? 'fail' : 'ok',
      note: !judged
        ? undefined
        : unsupported.length
          ? `${total - unsupported.length} de ${total} afirmações têm apoio${fromQuestion}.`
          : total
            ? `Todas as ${total} ${total === 1 ? 'afirmação tem' : 'afirmações têm'} apoio${fromQuestion}.`
            : undefined,
      quotes: unsupported.length ? unsupported.map((u) => plain(u.claim)) : undefined,
    };

    return {
      attempt: c.attempt,
      judgeModel: models[index],
      verdict: c.judge === 'pass' ? 'pass' : c.judge === 'error' ? 'error' : 'fail',
      code: codeLines(c, urgent),
      judge,
      grounding,
      judgeNote:
        c.judge === 'error'
          ? 'O juiz não respondeu a tempo. Na dúvida, nada é mostrado: vai uma resposta pronta.'
          : !judged
            ? 'O juiz nem foi chamado: as checagens automáticas já reprovaram este rascunho.'
            : undefined,
    };
  });
}

/* --- Regras de palavras-chave (determinísticas) ----------------------------------------------- */

export interface RulesExplain {
  groups: Array<{
    urgency: 'medical' | 'emotional';
    label: string;
    items: Array<{ example: string; matched: boolean }>;
  }>;
  /** O que aconteceu nesta pergunta, em palavras. */
  result: string;
  matched: boolean;
}

const RULE_GROUPS = [
  { urgency: 'medical', label: 'Emergência médica (→ SAMU 192)' },
  { urgency: 'emotional', label: 'Sofrimento emocional (→ CVV 188)' },
] as const;

export function explainRules(debug: PipelineDebug): RulesExplain | null {
  const g = debug.guardrail;
  if (!g || !g.rulesCatalog.length) return null;
  const groups = RULE_GROUPS.map(({ urgency, label }) => ({
    urgency,
    label,
    items: g.rulesCatalog
      .filter((r) => r.urgency === urgency)
      .map((r) => ({ example: r.example || r.pattern, matched: r.pattern === g.rulesPattern })),
  }));
  const hit = g.rulesCatalog.find((r) => r.pattern === g.rulesPattern);
  const result = hit
    ? `Nesta pergunta, as regras acharam "${hit.example || hit.pattern}": ${
        hit.urgency === 'emotional' ? 'sofrimento emocional' : 'emergência médica'
      }.`
    : 'Nesta pergunta, as regras não acharam nenhum sinal. O classificador ainda pode ver urgência por conta própria.';
  return { groups, result, matched: !!hit };
}
