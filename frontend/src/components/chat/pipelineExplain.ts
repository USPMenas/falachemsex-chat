import type { PipelineDebug } from '../../types/chat';
import { pipelinePt, type PipelineMessages } from '../../i18n/pipeline.pt';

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

const options = (labels: Record<string, { label: string; hint: string }>): Option[] =>
  Object.entries(labels).map(([key, o]) => ({ key, ...o }));

export function explainTriage(
  debug: PipelineDebug,
  p: PipelineMessages = pipelinePt,
): Triage | null {
  const t = p.triage;
  const g = debug.guardrail;
  if (!g) return null;
  const urgent = g.urgent;
  const attention = !!g.classifierOutput?.attention;
  const pick = (list: Option[], chosen: (key: string) => boolean) =>
    list.map((o) => ({ ...o, chosen: chosen(o.key) }));

  const notes: string[] = [];
  if (!g.classifierOk) {
    notes.push(t.noteClassifierFailed);
  }
  const classifierUrgency = g.classifierOutput?.urgency ?? 'none';
  if (urgent.length && g.rulesUrgency !== 'none' && classifierUrgency !== g.rulesUrgency) {
    notes.push(t.noteDisagree);
  }
  if (urgent.length && g.route !== 'in_scope') {
    notes.push(t.noteUrgentContinues);
  }
  if (urgent.length && attention) {
    notes.push(t.noteAlsoDeadline);
  }

  return {
    groups: [
      {
        key: 'urgency',
        label: t.urgencyLabel,
        options: pick(options(t.urgency), (k) =>
          k === 'none' ? !urgent.length : urgent.includes(k),
        ),
      },
      {
        key: 'route',
        label: t.routeLabel,
        options: pick(options(t.route), (k) => k === g.route),
      },
      {
        key: 'deadline',
        label: t.deadlineLabel,
        options: pick(options(t.deadline), (k) => (k === 'yes') === attention),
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

/** As perguntas do juiz em linguagem simples (em português; os outros idiomas em src/i18n). */
export const JUDGE_QUESTIONS: Record<string, string> = pipelinePt.judgeQuestions;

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

function codeLines(c: CheckEntry, urgent: string[], p: PipelineMessages): ReviewLine[] {
  const t = p.review;
  const failures = c.codeFailures;
  const repairs = c.repairs;
  const lines: ReviewLine[] = [
    {
      key: 'leak',
      label: t.leak,
      state: failures.includes('prompt_leak') ? 'fail' : 'ok',
    },
  ];
  lines.push(
    failures.includes('no_citations')
      ? {
          key: 'citations',
          label: t.citations,
          state: 'fail',
          note: t.citationsMissing,
        }
      : repairs.includes('invalid_citations_dropped')
        ? {
            key: 'citations',
            label: t.citations,
            state: 'fixed',
            note: t.citationsFixed,
          }
        : { key: 'citations', label: t.citations, state: 'ok' },
  );
  const inserted = repairs.find((r) => r.startsWith('alert_inserted'));
  const contacts = [...new Set([...urgent, ...(inserted?.split(':')[1]?.split('+') ?? [])])];
  if (contacts.length) {
    lines.push({
      key: 'contacts',
      label: t.contacts(contacts.map((k) => CONTACT_LABEL[k] ?? k).join(t.and)),
      state: inserted ? 'fixed' : 'ok',
      note: inserted ? t.contactsFixed : undefined,
    });
  }
  const cleaned = repairs.includes('html_stripped') || repairs.includes('source_marks_stripped');
  lines.push({
    key: 'format',
    label: t.format,
    state: cleaned ? 'fixed' : 'ok',
    note: cleaned ? t.formatFixed : undefined,
  });
  return lines;
}

export function explainChecks(debug: PipelineDebug, p: PipelineMessages = pipelinePt): Review[] {
  const t = p.review;
  const urgent = debug.guardrail?.urgent ?? [];
  const models = judgeModels(debug);
  return debug.check.map((c, index) => {
    const judged = c.judge === 'pass' || c.judge === 'fail';
    const judge: ReviewLine[] = judged
      ? c.checklist.map((a) => ({
          key: a.id,
          label: p.judgeQuestions[a.id] ?? a.question,
          state: a.violation ? 'fail' : 'ok',
          quotes: a.violation && a.quote ? [plain(a.quote)] : undefined,
        }))
      : Object.entries(p.judgeQuestions)
          .filter(
            ([id]) => id !== 'clinical_recommendation' || debug.profile !== 'health-professional',
          )
          .map(([id, label]) => ({ key: id, label, state: 'skipped' as const }));

    const unsupported = c.claimList.filter(
      (cl) => !/^S\d+$/.test(cl.support) && cl.support !== 'allowlist' && cl.support !== 'question',
    );
    const total = c.claimList.length;
    const repeated = c.claimList.filter((cl) => cl.support === 'question').length;
    const fromQuestion = repeated ? t.fromQuestion(repeated) : '';
    const grounding: ReviewLine = {
      key: 'grounding',
      label: t.grounding,
      state: !judged ? 'skipped' : unsupported.length ? 'fail' : 'ok',
      note: !judged
        ? undefined
        : unsupported.length
          ? t.groundingSome(total - unsupported.length, total, fromQuestion)
          : total
            ? t.groundingAll(total, fromQuestion)
            : undefined,
      quotes: unsupported.length ? unsupported.map((u) => plain(u.claim)) : undefined,
    };

    return {
      attempt: c.attempt,
      judgeModel: models[index],
      verdict: c.judge === 'pass' ? 'pass' : c.judge === 'error' ? 'error' : 'fail',
      code: codeLines(c, urgent, p),
      judge,
      grounding,
      judgeNote: c.judge === 'error' ? t.judgeError : !judged ? t.judgeSkipped : undefined,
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
  /** As regras dos outros idiomas também rodam: só são citadas (ex.: "inglês"). */
  otherLanguages?: string;
}

const RULE_GROUPS = ['medical', 'emotional'] as const;

/**
 * As regras no idioma da resposta (`language`, padrão: o da pergunta, ou pt-BR). As dos outros
 * idiomas rodam também e ficam fora da lista, a não ser a que casou com esta pergunta.
 */
export function explainRules(
  debug: PipelineDebug,
  p: PipelineMessages = pipelinePt,
  language: string = debug.language ?? 'pt-BR',
): RulesExplain | null {
  const g = debug.guardrail;
  if (!g || !g.rulesCatalog.length) return null;
  const ruleLanguage = (r: { language?: string }) => r.language ?? 'pt-BR';
  const shown = g.rulesCatalog.filter(
    (r) => ruleLanguage(r) === language || r.pattern === g.rulesPattern,
  );
  const others = [...new Set(g.rulesCatalog.map(ruleLanguage).filter((l) => l !== language))].map(
    (l) => p.languages[l] ?? l,
  );
  const groups = RULE_GROUPS.map((urgency) => ({
    urgency,
    label: p.rules[urgency],
    items: shown
      .filter((r) => r.urgency === urgency)
      .map((r) => ({ example: r.example || r.pattern, matched: r.pattern === g.rulesPattern })),
  }));
  const hit = g.rulesCatalog.find((r) => r.pattern === g.rulesPattern);
  const result = hit
    ? p.rules.hit(hit.example || hit.pattern, hit.urgency === 'emotional')
    : p.rules.none;
  return {
    groups,
    result,
    matched: !!hit,
    otherLanguages: others.length ? p.rules.otherLanguages(others.join(p.review.and)) : undefined,
  };
}
