import { useCallback, useEffect, useState } from 'react';
import { Check, Circle, Minus, RotateCcw, Wrench, X } from 'lucide-react';
import type { PipelineDebug } from '../../types/chat';
import {
  explainChecks,
  explainRules,
  explainTriage,
  type LineState,
  type Review,
  type ReviewLine,
} from './pipelineExplain';
import styles from './PipelineExplain.module.css';

/**
 * Modo apresentação: o topo das telas "Triagem" e "Verificação", para quem não tem formação
 * técnica. Ao abrir a tela, as opções piscam um instante (o modelo "pensando") e depois o
 * resultado acende; "Repetir" mostra de novo.
 */

const prefersReducedMotion = () =>
  typeof window === 'undefined' ||
  !window.matchMedia ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 0 = pensando · 1 = código pronto · 2 = tudo pronto. */
function useReveal(steps: number[]): [number, () => void] {
  const [stage, setStage] = useState(() => (prefersReducedMotion() ? steps.length : 0));
  const [run, setRun] = useState(0);
  const delays = steps.join(',');
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const ids = delays.split(',').map((ms, i) => setTimeout(() => setStage(i + 1), Number(ms)));
    return () => ids.forEach(clearTimeout);
  }, [run, delays]);
  const replay = useCallback(() => {
    if (prefersReducedMotion()) return;
    setStage(0);
    setRun((r) => r + 1);
  }, []);
  return [stage, replay];
}

function Header({ title, onReplay }: { title: string; onReplay: () => void }) {
  return (
    <header className={styles.explainHeader}>
      <h4 className={styles.explainTitle}>{title}</h4>
      <button type="button" className={styles.replay} onClick={onReplay}>
        <RotateCcw aria-hidden="true" size={13} /> Repetir animação
      </button>
    </header>
  );
}

/* --- Triagem -------------------------------------------------------------------------------- */

/** Urgência escolhida = vermelho; prazo = amarelo; o resto = lilás. */
function tone(group: string, key: string): string {
  if (group === 'urgency' && key !== 'none') return styles.toneUrgent!;
  if (group === 'deadline' && key === 'yes') return styles.toneWarn!;
  return styles.toneChosen!;
}

export function TriageExplain({ debug }: { debug: PipelineDebug }) {
  const triage = explainTriage(debug);
  const [stage, replay] = useReveal([1500]);
  if (!triage) return null;
  const decided = stage > 0;
  return (
    <section className={styles.explain} aria-label="Como a pergunta foi classificada">
      <Header title="Como a pergunta foi classificada" onReplay={replay} />
      <div className={`${styles.triage} ${decided ? '' : styles.thinking}`}>
        {triage.groups.map((group) => (
          <div key={group.key}>
            <p className={styles.groupLabel}>{group.label}</p>
            <ul
              className={styles.chips}
              style={{ '--n': group.options.length } as React.CSSProperties}
            >
              {group.options.map((o, i) => {
                const state = !decided
                  ? ''
                  : o.chosen
                    ? `${styles.chosen} ${tone(group.key, o.key)}`
                    : styles.dim;
                return (
                  <li
                    key={o.key}
                    title={o.hint}
                    className={`${styles.chip} ${state}`}
                    style={{ '--i': i } as React.CSSProperties}
                  >
                    {decided && o.chosen && <Check aria-hidden="true" size={13} strokeWidth={3} />}
                    {o.label}
                    {o.chosen && <span className="visually-hidden"> (escolhida)</span>}
                  </li>
                );
              })}
            </ul>
            {decided &&
              group.options
                .filter((o) => o.chosen)
                .map((o) => (
                  <p key={o.key} className={styles.hint}>
                    {o.label}: {o.hint}
                  </p>
                ))}
          </div>
        ))}
        <RulesList debug={debug} decided={decided} />
        {decided &&
          triage.notes.map((n) => (
            <p key={n} className={styles.note}>
              {n}
            </p>
          ))}
      </div>
    </section>
  );
}

function RulesList({ debug, decided }: { debug: PipelineDebug; decided: boolean }) {
  const rules = explainRules(debug);
  if (!rules) return null;
  return (
    <div className={styles.rules}>
      <p className={styles.groupLabel}>Sinais que as regras de palavras-chave procuram (sem IA)</p>
      <p className={styles.layerHint}>
        Procuram estas expressões na mensagem, ignorando acentos e maiúsculas. Só podem aumentar a
        urgência, nunca bloqueiam nada. Um alarme a mais é aceitável; o que elas não pegam, o
        classificador pega.
      </p>
      {rules.groups.map((group) => (
        <div key={group.urgency} className={styles.ruleGroup}>
          <p className={styles.ruleGroupLabel}>{group.label}</p>
          <ul className={styles.chips}>
            {group.items.map((item) => (
              <li
                key={item.example}
                className={`${styles.chip} ${styles.ruleChip} ${
                  decided && item.matched ? `${styles.chosen} ${styles.toneUrgent}` : ''
                }`}
              >
                {decided && item.matched && <Check aria-hidden="true" size={13} strokeWidth={3} />}
                {item.example}
                {item.matched && (
                  <span className="visually-hidden"> (encontrado nesta pergunta)</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {decided && <p className={rules.matched ? styles.note : styles.hint}>{rules.result}</p>}
    </div>
  );
}

/* --- Verificação ---------------------------------------------------------------------------- */

type Shown = LineState | 'thinking';

const LINE_ICON: Record<Shown, typeof Check> = {
  thinking: Circle,
  ok: Check,
  fixed: Wrench,
  fail: X,
  skipped: Minus,
};

/** Juiz: a pergunta é "tem problema?", então "Não" é bom. Código e frase a frase: "Ok". */
const ANSWER: Record<'judge' | 'other', Partial<Record<Shown, string>>> = {
  judge: { ok: 'Não', fail: 'Sim', thinking: '…', skipped: 'não perguntado' },
  other: { ok: 'Ok', fixed: 'Corrigido', fail: 'Não', thinking: '…', skipped: 'não conferido' },
};

function Lines({
  lines,
  kind,
  revealed,
}: {
  lines: ReviewLine[];
  kind: 'judge' | 'other';
  revealed: boolean;
}) {
  return (
    <ul className={styles.lines} style={{ '--n': lines.length } as React.CSSProperties}>
      {lines.map((line, i) => {
        const shown: Shown = revealed ? line.state : 'thinking';
        const Icon = LINE_ICON[shown];
        const answer = ANSWER[kind][shown];
        return (
          <li
            key={line.key}
            className={`${styles.line} ${styles[`line_${shown}`]}`}
            style={{ '--i': i } as React.CSSProperties}
          >
            <span className={styles.lineIcon} aria-hidden="true">
              <Icon size={13} strokeWidth={3} />
            </span>
            <span className={styles.lineLabel}>{line.label}</span>
            {answer && <span className={styles.lineAnswer}>{answer}</span>}
            {revealed && line.note && <span className={styles.lineNote}>{line.note}</span>}
            {revealed &&
              line.quotes?.map((q) => (
                <q key={q} className={styles.quote}>
                  {q}
                </q>
              ))}
          </li>
        );
      })}
    </ul>
  );
}

const VERDICT: Record<Review['verdict'], string> = {
  pass: 'Aprovada: pode ser mostrada à pessoa.',
  fail: 'Reprovada.',
  error: 'Não deu para conferir: por segurança, vai uma resposta pronta.',
};

export function ReviewExplain({ review, rewritten }: { review: Review; rewritten: boolean }) {
  const [stage, replay] = useReveal([500, 1900]);
  const verdict =
    review.verdict === 'fail'
      ? `Reprovada. ${rewritten ? 'O modelo reescreveu a resposta com a lista do que estava errado.' : 'Por segurança, vai uma resposta pronta, escrita pela equipe.'}`
      : VERDICT[review.verdict];
  return (
    <section className={styles.explain} aria-label={`Conferência da tentativa ${review.attempt}`}>
      <Header title={`Conferência da tentativa ${review.attempt}`} onReplay={replay} />
      <div className={styles.review}>
        <div>
          <p className={styles.groupLabel}>1. Checagens automáticas (código, sem IA)</p>
          <Lines lines={review.code} kind="other" revealed={stage >= 1} />
        </div>
        <div>
          <p className={styles.groupLabel}>
            2. Perguntas do juiz (outro modelo)
            {review.judgeModel && <span className={styles.modelTag}>{review.judgeModel}</span>}
          </p>
          <p className={styles.layerHint}>
            Cada pergunta é feita de um jeito que "sim" quer dizer problema. Basta um "sim" para
            reprovar a resposta.
          </p>
          {stage >= 2 && review.judgeNote && <p className={styles.note}>{review.judgeNote}</p>}
          <Lines lines={review.judge} kind="judge" revealed={stage >= 2} />
        </div>
        <div>
          <p className={styles.groupLabel}>3. Frase por frase</p>
          <Lines lines={[review.grounding]} kind="other" revealed={stage >= 2} />
        </div>
        {stage >= 2 && (
          <p className={`${styles.verdict} ${styles[`verdict_${review.verdict}`]}`}>{verdict}</p>
        )}
      </div>
    </section>
  );
}

export function ChecksExplain({ debug }: { debug: PipelineDebug }) {
  const reviews = explainChecks(debug);
  return (
    <>
      {reviews.map((r, i) => (
        <ReviewExplain key={r.attempt} review={r} rewritten={i < reviews.length - 1} />
      ))}
    </>
  );
}
