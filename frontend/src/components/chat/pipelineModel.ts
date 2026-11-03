import type { PipelineDebug } from '../../types/chat';
import { PATHS } from './pipelineLabels';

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

export function describeSteps(d: PipelineDebug): StepInfo[] {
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
    { key: 'question', title: 'Pergunta', subtitle: 'o que a pessoa enviou', state: 'done' },
    {
      key: 'guardrail',
      title: 'Triagem',
      subtitle: 'regras + classificador',
      state: fixed ? 'exit' : d.guardrail ? 'done' : 'fail',
      time: d.guardrail?.ms ?? d.stagesMs.guardrail,
    },
    {
      key: 'retrieval',
      title: 'Busca',
      subtitle: 'trechos do material',
      state: retrievalState,
      time: d.stagesMs.retrieval,
    },
    {
      key: 'generation',
      title: 'Geração',
      subtitle: 'modelo escreve',
      state: generationState,
      time: d.stagesMs.generation,
      badge: attempts > 1 ? `${attempts} tentativas` : undefined,
    },
    {
      key: 'check',
      title: 'Verificação',
      subtitle: 'código + juiz',
      state: checkState,
      time: d.stagesMs.check,
      badge: rejected ? `${rejected} reprovada${rejected > 1 ? 's' : ''}` : undefined,
    },
    {
      key: 'answer',
      title: 'Resposta',
      subtitle: PATHS[d.path] ?? d.path,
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

export function timelineSegments(d: PipelineDebug): Segment[] {
  const out: Segment[] = [];
  const push = (label: string, value: number | undefined, kind: Segment['kind']) => {
    if (value && value > 0) out.push({ label, ms: value, kind });
  };
  push('Triagem', d.guardrail?.ms ?? d.stagesMs.guardrail, 'guardrail');
  push('Busca', d.stagesMs.retrieval, 'retrieval');
  const n = Math.max(d.generation.length, d.check.length);
  for (let i = 0; i < n; i++) {
    const suffix = n > 1 ? ` ${i + 1}` : '';
    push(`Geração${suffix}`, d.generation[i]?.ms, 'generation');
    push(`Verificação${suffix}`, d.check[i]?.ms, 'check');
  }
  const sum = out.reduce((a, s) => a + s.ms, 0);
  if (d.totalMs && d.totalMs - sum > 50) push('Outros', d.totalMs - sum, 'other');
  return out;
}
