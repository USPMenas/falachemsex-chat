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
              ? [{ id: o.id, score: num(o.score) ?? 0, similarity: num(o.similarity) ?? 0 }]
              : [];
          }),
          context: arr(r.context).flatMap((c) => {
            const o = obj(c);
            return o && typeof o.id === 'string'
              ? [{ id: o.id, chunks: strs(o.chunks), expanded: o.expanded === true }]
              : [];
          }),
        }
      : undefined;

  const generation = arr(d.generation).flatMap((x) => {
    const o = obj(x);
    return o
      ? [
          {
            model: str(o.model),
            safetyLevel: str(o.safety_level),
            sourceIds: strs(o.source_ids),
            coverage: str(o.coverage),
            tokens: pair(o.tokens),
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
        rules: strs(o.rules),
        claims: num(o.claims),
        raiseTo: typeof o.raise_to === 'string' ? o.raise_to : undefined,
        violations: arr(detail?.violations).flatMap((v) => {
          const vo = obj(v);
          return vo ? [{ rule: str(vo.rule), quote: str(vo.quote) }] : [];
        }),
        unsupported: strs(detail?.unsupported),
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
    stagesMs,
    guardrail,
    retrieval,
    generation,
    check,
    usage,
  };
}
