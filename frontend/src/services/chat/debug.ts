import type { PipelineDebug } from '../../types/chat';

/**
 * Lê o objeto `debug` do backend (snake_case, só em APP_ENV=dev) de forma defensiva:
 * campos ausentes ou de tipo errado viram valores neutros, e um objeto inválido é ignorado.
 * Nunca quebra a resposta principal.
 */
type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Json) : undefined;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const strs = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === 'string');
const pair = (v: unknown): [number, number] => {
  const [a, b] = arr(v);
  return [num(a) ?? 0, num(b) ?? 0];
};

function parseRanks(v: unknown): { vector?: number; text?: number; substance?: number } {
  const o = obj(v) ?? {};
  const out: { vector?: number; text?: number; substance?: number } = {};
  for (const k of ['vector', 'text', 'substance'] as const) {
    const n = num(o[k]);
    if (n !== undefined) out[k] = n;
  }
  return out;
}

function parseClassifier(v: unknown) {
  const o = obj(v);
  if (!o || typeof o.route !== 'string') return undefined;
  return {
    route: o.route,
    urgency: str(o.urgency, 'none'),
    attention: o.attention === true,
    searchQuery: str(o.search_query),
    reasonCode: str(o.reason_code),
  };
}

export function parseDebug(raw: unknown): PipelineDebug | undefined {
  const d = obj(raw);
  if (!d || typeof d.path !== 'string') return undefined;

  const stagesMs: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj(d.stages_ms) ?? {})) {
    const n = num(v);
    if (n !== undefined) stagesMs[k] = n;
  }

  const g = obj(d.guardrail);
  const guardrail =
    g && typeof g.route === 'string'
      ? {
          route: g.route,
          urgent: strs(g.urgent),
          rulesUrgency: str(g.rules_urgency, 'none'),
          safetyFloor: str(g.safety_floor, 'normal'),
          reasonCode: str(g.reason_code),
          classifierOk: g.classifier_ok === true,
          searchQuery: str(g.search_query),
          rulesPattern: typeof g.rules_pattern === 'string' ? g.rules_pattern : undefined,
          rulesCatalog: arr(g.rules_catalog).flatMap((r) => {
            const o = obj(r);
            return o && typeof o.pattern === 'string'
              ? [
                  {
                    urgency: str(o.urgency, 'medical'),
                    pattern: o.pattern,
                    example: str(o.example),
                    language: str(o.language, 'pt-BR'),
                  },
                ]
              : [];
          }),
          classifierOutput: parseClassifier(g.classifier_output),
          model: typeof g.model === 'string' ? g.model : undefined,
          ms: num(g.ms),
        }
      : undefined;

  const r = obj(d.retrieval);
  const retrieval =
    r && num(r.best_similarity) !== undefined
      ? {
          bestSimilarity: num(r.best_similarity)!,
          weak: r.weak === true,
          hits: arr(r.hits).flatMap((h) => {
            const o = obj(h);
            return o && typeof o.id === 'string'
              ? [
                  {
                    id: o.id,
                    score: num(o.score) ?? 0,
                    similarity: num(o.similarity) ?? 0,
                    ranks: parseRanks(o.ranks),
                  },
                ]
              : [];
          }),
          context: arr(r.context).flatMap((c) => {
            const o = obj(c);
            return o && typeof o.id === 'string'
              ? [
                  {
                    id: o.id,
                    chunks: strs(o.chunks),
                    expanded: o.expanded === true,
                    title: typeof o.title === 'string' ? o.title : undefined,
                    document: typeof o.document === 'string' ? o.document : undefined,
                    chars: num(o.chars),
                    text: typeof o.text === 'string' ? o.text : undefined,
                  },
                ]
              : [];
          }),
          substances: {
            strong: strs(obj(r.substances)?.strong),
            slang: strs(obj(r.substances)?.slang),
          },
        }
      : undefined;

  const generation = arr(d.generation).flatMap((x, i) => {
    const o = obj(x);
    return o
      ? [
          {
            model: str(o.model),
            safetyLevel: str(o.safety_level),
            sourceIds: strs(o.source_ids),
            coverage: str(o.coverage),
            tokens: pair(o.tokens),
            attempt: num(o.attempt) ?? i + 1,
            content: str(o.content),
            feedback: strs(o.feedback),
            prompt: arr(o.prompt).flatMap((m) => {
              const mo = obj(m);
              return mo ? [{ role: str(mo.role), content: str(mo.content) }] : [];
            }),
            ms: num(o.ms),
          },
        ]
      : [];
  });

  const check = arr(d.check).flatMap((x, i) => {
    const o = obj(x);
    if (!o) return [];
    const detail = obj(o.detail);
    return [
      {
        attempt: num(o.attempt) ?? i + 1,
        repairs: strs(o.repairs),
        codeFailures: strs(o.code_failures),
        judge: typeof o.judge === 'string' ? o.judge : undefined,
        model: typeof o.model === 'string' ? o.model : undefined,
        rules: strs(o.rules),
        claims: num(o.claims),
        raiseTo: typeof o.raise_to === 'string' ? o.raise_to : undefined,
        violations: arr(detail?.violations).flatMap((v) => {
          const vo = obj(v);
          return vo ? [{ rule: str(vo.rule), quote: str(vo.quote) }] : [];
        }),
        unsupported: strs(detail?.unsupported),
        ms: num(o.ms),
        repairedContent: typeof o.repaired_content === 'string' ? o.repaired_content : undefined,
        checklist: arr(detail?.checklist).flatMap((a) => {
          const ao = obj(a);
          return ao && typeof ao.id === 'string'
            ? [
                {
                  id: ao.id,
                  question: str(ao.question),
                  violation: ao.violation === true,
                  quote: str(ao.quote),
                },
              ]
            : [];
        }),
        claimList: arr(detail?.claims).flatMap((c) => {
          const co = obj(c);
          return co ? [{ claim: str(co.claim), support: str(co.support) }] : [];
        }),
      },
    ];
  });

  const usage = arr(d.usage).flatMap((x) => {
    const o = obj(x);
    return o ? [{ stage: str(o.stage), model: str(o.model), tokens: pair(o.tokens) }] : [];
  });

  return {
    path: d.path,
    reason: str(d.reason),
    errorKind: typeof d.error_kind === 'string' ? d.error_kind : undefined,
    totalMs: num(d.total_ms),
    question: typeof d.question === 'string' ? d.question : undefined,
    profile: typeof d.profile === 'string' ? d.profile : undefined,
    language: typeof d.language === 'string' ? d.language : undefined,
    stagesMs,
    guardrail,
    retrieval,
    generation,
    check,
    usage,
  };
}
