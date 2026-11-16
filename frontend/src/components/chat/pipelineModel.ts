import type { PipelineDebug } from '../../types/chat';
import { pipelinePt, type PipelineMessages } from '../../i18n/pipeline.pt';
import { label } from './pipelineLabels';

/** Estado de cada etapa e segmentos da linha do tempo, a partir do rastro do backend. */

export type StepKey = 'question' | 'guardrail' | 'retrieval' | 'generation' | 'check' | 'answer';
/** done = executada · exit = a resposta saiu por aqui · fail = falhou · skipped = não executada */
export type StepState = 'done' | 'exit' | 'fail' | 'skipped';

export interface StepInfo {
  key: StepKey;
  title: string;
  subtitle: string;
  state: StepState;
  time?: number;
  badge?: string;
}

const EXIT_AT_RETRIEVAL = new Set(['weak_retrieval', 'empty_context']);
const CHECK_FAILURES = new Set(['check_failed', 'no_time_to_regenerate', 'check_error']);

export function describeSteps(d: PipelineDebug, p: PipelineMessages = pipelinePt): StepInfo[] {
  const s = p.steps;
  const fixed = d.path === 'fixed_reply';
  const attempts = d.generation.length;
  const rejected = d.check.filter((c) => c.judge !== 'pass').length;

  const retrievalState: StepState = fixed
    ? 'skipped'
    : d.reason === 'retrieval_error'
      ? 'fail'
      : d.path === 'no_hits' && EXIT_AT_RETRIEVAL.has(d.reason)
        ? 'exit'
        : d.retrieval
          ? 'done'
          : 'skipped';

  const generationState: StepState =
    d.reason === 'generation_error'
      ? 'fail'
      : d.reason === 'not_in_material'
        ? 'exit'
        : attempts
          ? 'done'
          : 'skipped';

  const checkState: StepState = CHECK_FAILURES.has(d.reason)
    ? 'fail'
    : d.check.length
      ? 'done'
      : 'skipped';

  return [
    { key: 'question', ...s.question, state: 'done' },
    {
      key: 'guardrail',
      ...s.guardrail,
      state: fixed ? 'exit' : d.guardrail ? 'done' : 'fail',
      time: d.guardrail?.ms ?? d.stagesMs.guardrail,
    },
    {
      key: 'retrieval',
      ...s.retrieval,
      state: retrievalState,
      time: d.stagesMs.retrieval,
    },
    {
      key: 'generation',
      ...s.generation,
      state: generationState,
      time: d.stagesMs.generation,
      badge: attempts > 1 ? s.attempts(attempts) : undefined,
    },
    {
      key: 'check',
      ...s.check,
      state: checkState,
      time: d.stagesMs.check,
      badge: rejected ? s.rejected(rejected) : undefined,
    },
    {
      key: 'answer',
      title: s.answer.title,
      subtitle: label(p.paths, d.path),
      state: d.path === 'answer' ? 'done' : 'exit',
      time: d.totalMs,
    },
  ];
}

export interface Segment {
  label: string;
  ms: number;
  kind: 'guardrail' | 'retrieval' | 'generation' | 'check' | 'other';
}

export function timelineSegments(d: PipelineDebug, p: PipelineMessages = pipelinePt): Segment[] {
  const s = p.steps;
  const out: Segment[] = [];
  const push = (label: string, value: number | undefined, kind: Segment['kind']) => {
    if (value && value > 0) out.push({ label, ms: value, kind });
  };
  push(s.guardrail.title, d.guardrail?.ms ?? d.stagesMs.guardrail, 'guardrail');
  push(s.retrieval.title, d.stagesMs.retrieval, 'retrieval');
  const n = Math.max(d.generation.length, d.check.length);
  for (let i = 0; i < n; i++) {
    const suffix = n > 1 ? ` ${i + 1}` : '';
    push(`${s.generation.title}${suffix}`, d.generation[i]?.ms, 'generation');
    push(`${s.check.title}${suffix}`, d.check[i]?.ms, 'check');
  }
  const sum = out.reduce((a, s) => a + s.ms, 0);
  if (d.totalMs && d.totalMs - sum > 50) push(s.other, d.totalMs - sum, 'other');
  return out;
}
