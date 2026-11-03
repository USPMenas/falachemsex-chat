import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Workflow } from 'lucide-react';
import type { Message, PipelineDebug } from '../../types/chat';
import { Dialog } from '../common/Dialog';
import { PATHS, REASONS, ms } from './pipelineLabels';
import { describeSteps, timelineSegments, type StepInfo, type StepState } from './pipelineModel';
import {
  AnswerView,
  CheckView,
  GenerationView,
  GuardrailView,
  QuestionView,
  RetrievalView,
} from './PipelineStepViews';
import styles from './PipelineViewer.module.css';

/**
 * Modo apresentação (dev): a mesma resposta vista etapa por etapa, com o que cada modelo
 * respondeu. Diagrama do fluxo no topo (clicável), linha do tempo, e uma tela por etapa,
 * navegável com os botões ou com as setas ← →.
 */

const STATE_LABEL: Record<StepState, string> = {
  done: 'executada',
  exit: 'a resposta saiu aqui',
  fail: 'falhou',
  skipped: 'não executada',
};

function Flow({
  steps,
  current,
  onSelect,
}: {
  steps: StepInfo[];
  current: number;
  onSelect: (i: number) => void;
}) {
  return (
    <ol className={styles.flow} aria-label="Fluxo do pipeline">
      {steps.map((s, i) => (
        <li key={s.key} className={styles.flowItem}>
          <button
            type="button"
            className={`${styles.node} ${styles[s.state]} ${i === current ? styles.current : ''}`}
            aria-current={i === current ? 'step' : undefined}
            onClick={() => onSelect(i)}
          >
            <span className={styles.nodeTitle}>
              {i}. {s.title}
            </span>
            <span className={styles.nodeSub}>{s.subtitle}</span>
            <span className={styles.nodeMeta}>
              {s.state === 'skipped' ? STATE_LABEL.skipped : s.time !== undefined ? ms(s.time) : ''}
            </span>
            {s.badge && <span className={styles.badge}>{s.badge}</span>}
            <span className="visually-hidden"> ({STATE_LABEL[s.state]})</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Timeline({ debug }: { debug: PipelineDebug }) {
  const segments = timelineSegments(debug);
  const total = segments.reduce((a, s) => a + s.ms, 0);
  if (!total) return null;
  return (
    <figure className={styles.timeline}>
      <figcaption className={styles.timelineCaption}>
        Linha do tempo · total {ms(debug.totalMs ?? total)}
      </figcaption>
      <div
        className={styles.bar}
        role="img"
        aria-label={segments.map((s) => `${s.label} ${ms(s.ms)}`).join(', ')}
      >
        {segments.map((s, i) => (
          <span
            key={i}
            className={`${styles.segment} ${styles[`seg_${s.kind}`]}`}
            style={{ flexGrow: s.ms }}
            title={`${s.label}: ${ms(s.ms)}`}
          >
            {s.ms / total > 0.09 && (
              <>
                {s.label} <span className={styles.segTime}>{ms(s.ms)}</span>
              </>
            )}
          </span>
        ))}
      </div>
    </figure>
  );
}

export function PipelineViewer({
  debug,
  message,
  onClose,
}: {
  debug: PipelineDebug;
  message: Message;
  onClose: () => void;
}) {
  const steps = describeSteps(debug);
  const [current, setCurrent] = useState(0);
  const go = (i: number) => setCurrent(Math.max(0, Math.min(steps.length - 1, i)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
      if (e.key === 'ArrowRight') setCurrent((c) => Math.min(steps.length - 1, c + 1));
      if (e.key === 'ArrowLeft') setCurrent((c) => Math.max(0, c - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steps.length]);

  const step = steps[current]!;
  const reason = debug.reason ? (REASONS[debug.reason] ?? debug.reason) : '';

  return (
    <Dialog
      title="Como esta resposta foi construída"
      onClose={onClose}
      size="full"
      icon={<Workflow size={19} strokeWidth={2.2} />}
    >
      <div className={styles.viewer}>
        <p className={styles.summary}>
          <strong>{PATHS[debug.path] ?? debug.path}</strong>
          {reason && <> · {reason}</>} · {ms(debug.totalMs)} · use ← → para navegar
        </p>
        <Flow steps={steps} current={current} onSelect={go} />
        <Timeline debug={debug} />

        <section className={styles.stage} aria-labelledby="pipeline-stage-title">
          <header className={styles.stageHeader}>
            <h3 id="pipeline-stage-title" className={styles.stageTitle}>
              {current}. {step.title}
              <span className={styles.stateChip}>{STATE_LABEL[step.state]}</span>
            </h3>
            <div className={styles.nav}>
              <button
                type="button"
                className={styles.navButton}
                onClick={() => go(current - 1)}
                disabled={current === 0}
              >
                <ChevronLeft aria-hidden="true" size={16} /> Anterior
              </button>
              <button
                type="button"
                className={styles.navButton}
                onClick={() => go(current + 1)}
                disabled={current === steps.length - 1}
              >
                Próxima <ChevronRight aria-hidden="true" size={16} />
              </button>
            </div>
          </header>
          <div className={styles.stageBody}>
            {step.key === 'question' && <QuestionView debug={debug} />}
            {step.key === 'guardrail' && <GuardrailView debug={debug} />}
            {step.key === 'retrieval' && <RetrievalView debug={debug} />}
            {step.key === 'generation' && <GenerationView debug={debug} />}
            {step.key === 'check' && <CheckView debug={debug} />}
            {step.key === 'answer' && <AnswerView debug={debug} message={message} />}
          </div>
        </section>
      </div>
    </Dialog>
  );
}
