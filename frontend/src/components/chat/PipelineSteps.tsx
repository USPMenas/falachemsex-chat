import { Presentation } from 'lucide-react';
import type { PipelineDebug } from '../../types/chat';
import { judgeModels } from './pipelineExplain';
import { label, ms, tokens } from './pipelineLabels';
import { useT } from '../../i18n';
import styles from './PipelineSteps.module.css';

/**
 * Painel "Ver etapas" (modo dev): o caminho que a mensagem percorreu no backend.
 * Só aparece quando o backend envia `debug` (APP_ENV=dev). Os nomes técnicos (ids de
 * trechos, códigos de regra) ficam como vieram, para bater com os logs e os evals.
 */

const shortId = (id: string) => id.split('/').slice(1).join(' › ') || id;

interface StepProps {
  n: number;
  title: string;
  time?: number;
  skipped?: string;
  children?: React.ReactNode;
}

function Step({ n, title, time, skipped, children }: StepProps) {
  const t = useT().pipeline.panel;
  return (
    <li className={`${styles.step} ${skipped ? styles.skipped : ''}`}>
      <div className={styles.stepHeader}>
        <span className={styles.number} aria-hidden="true">
          {n}
        </span>
        <h5 className={styles.stepTitle}>{title}</h5>
        <span className={styles.time}>{skipped ? t.notRun : ms(time)}</span>
      </div>
      {skipped ? <p className={styles.note}>{skipped}</p> : children}
    </li>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.row}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Codes({ items, tone }: { items: string[]; tone?: 'bad' | 'fix' }) {
  const t = useT().pipeline.panel;
  if (!items.length) return <span className={styles.muted}>{t.none}</span>;
  return (
    <span className={styles.codes}>
      {items.map((c) => (
        <code key={c} className={`${styles.code} ${tone ? styles[tone] : ''}`}>
          {c}
        </code>
      ))}
    </span>
  );
}

export function PipelineSteps({
  debug,
  id,
  onPresent,
}: {
  debug: PipelineDebug;
  id?: string;
  /** Abre o modo apresentação (tela cheia). */
  onPresent?: () => void;
}) {
  const all = useT();
  const p = all.pipeline;
  const t = p.panel;
  const tok = (v: [number, number]) => tokens(v, all.locale, p.tokens);
  const g = debug.guardrail;
  const r = debug.retrieval;
  const totalTokens = debug.usage.reduce<[number, number]>(
    ([a, b], u) => [a + u.tokens[0], b + u.tokens[1]],
    [0, 0],
  );
  const stoppedAtGuardrail = debug.path === 'fixed_reply';
  const noGeneration = !debug.generation.length;

  return (
    <section id={id} className={styles.panel} aria-label={t.label}>
      <header className={styles.header}>
        <h4 className={styles.title}>{t.title}</h4>
        <span>
          {label(p.paths, debug.path)}
          {debug.reason && <> · {label(p.reasons, debug.reason)}</>} · {t.total} {ms(debug.totalMs)}
        </span>
        {onPresent && (
          <button type="button" className={styles.present} onClick={onPresent}>
            <Presentation aria-hidden="true" size={15} />
            {t.present}
          </button>
        )}
      </header>

      <ol className={styles.steps}>
        <Step n={1} title={t.guardrailTitle} time={debug.stagesMs.guardrail}>
          {g && (
            <dl className={styles.rows}>
              <Row label={t.route}>{label(p.routes, g.route)}</Row>
              <Row label={t.urgency}>
                {g.urgent.length
                  ? g.urgent.map((u) => label(p.urgency, u)).join(' + ')
                  : label(p.urgency, 'none')}
                <span className={styles.muted}>
                  {' '}
                  {t.rulesUrgency(label(p.urgency, g.rulesUrgency))}
                </span>
              </Row>
              <Row label={t.minLevel}>{label(p.levels, g.safetyFloor)}</Row>
              <Row label={t.reason}>
                <code className={styles.code}>{g.reasonCode}</code>
                {!g.classifierOk && <span className={styles.bad}> {t.classifierFailed}</span>}
              </Row>
              <Row label={t.searchQuery}>“{g.searchQuery}”</Row>
              {debug.language && <Row label={t.language}>{label(p.languages, debug.language)}</Row>}
              {g.model && (
                <Row label={t.classifier}>
                  <code className={styles.code}>{g.model}</code>
                </Row>
              )}
            </dl>
          )}
        </Step>

        <Step
          n={2}
          title={t.retrievalTitle}
          time={debug.stagesMs.retrieval}
          skipped={stoppedAtGuardrail ? t.skippedFixed : !r ? t.skippedNotDone : undefined}
        >
          {r && (
            <>
              <dl className={styles.rows}>
                <Row label={t.bestSimilarity}>
                  {r.bestSimilarity.toFixed(3)}
                  {r.weak && <span className={styles.bad}> {t.weak}</span>}
                </Row>
              </dl>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">{t.excerpt}</th>
                    <th scope="col">{t.score}</th>
                    <th scope="col">{t.similarity}</th>
                  </tr>
                </thead>
                <tbody>
                  {r.hits.map((h, i) => (
                    <tr key={h.id}>
                      <td>{i + 1}</td>
                      <td>
                        <code className={styles.code}>{h.id}</code>
                      </td>
                      <td>{h.score.toFixed(4)}</td>
                      <td>{h.similarity.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className={styles.subhead}>{t.sentToModel}</p>
              <ul className={styles.list}>
                {r.context.map((c, i) => (
                  <li key={c.id}>
                    <strong>S{i + 1}</strong> {shortId(c.id)}{' '}
                    <span className={styles.muted}>
                      ({c.expanded ? t.wholeSection : t.chunks(c.chunks.length)})
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Step>

        <Step
          n={3}
          title={t.generationTitle}
          time={debug.stagesMs.generation}
          skipped={noGeneration ? t.skippedNoGeneration : undefined}
        >
          <ul className={styles.list}>
            {debug.generation.map((d, i) => (
              <li key={i}>
                <strong>{t.attempt(i + 1)}</strong> · {d.model} · {t.level}{' '}
                {label(p.levels, d.safetyLevel)} · {t.coverageWord} {label(p.coverage, d.coverage)}{' '}
                · {t.sources} {d.sourceIds.join(', ') || '—'} ·{' '}
                <span className={styles.muted}>{tok(d.tokens)}</span>
              </li>
            ))}
          </ul>
        </Step>

        <Step
          n={4}
          title={t.checkTitle}
          time={debug.stagesMs.check}
          skipped={!debug.check.length ? t.skippedNothing : undefined}
        >
          {debug.check.map((c, i) => (
            <div key={c.attempt} className={styles.attempt}>
              <p className={styles.subhead}>
                {t.attempt(c.attempt)}:{' '}
                {c.judge === 'pass' ? (
                  <span className={styles.good}>{t.approved}</span>
                ) : c.judge === 'error' ? (
                  <span className={styles.bad}>{t.judgeError}</span>
                ) : (
                  <span className={styles.bad}>{t.rejected}</span>
                )}
                {c.claims !== undefined && (
                  <span className={styles.muted}> · {t.claimsChecked(c.claims)}</span>
                )}
                {c.raiseTo && (
                  <span className={styles.muted}>
                    {' '}
                    · {t.suggestedLevel(label(p.levels, c.raiseTo))}
                  </span>
                )}
              </p>
              <dl className={styles.rows}>
                {judgeModels(debug)[i] && (
                  <Row label={t.judge}>
                    <code className={styles.code}>{judgeModels(debug)[i]}</code>
                  </Row>
                )}
                <Row label={t.codeRepairs}>
                  <Codes items={c.repairs} tone="fix" />
                </Row>
                {c.codeFailures.length > 0 && (
                  <Row label={t.codeFailures}>
                    <Codes items={c.codeFailures} tone="bad" />
                  </Row>
                )}
                {c.judge && c.judge !== 'error' && (
                  <Row label={t.rulesViolated}>
                    <Codes items={c.rules} tone="bad" />
                  </Row>
                )}
              </dl>
              {(c.violations.length > 0 || c.unsupported.length > 0) && (
                <ul className={styles.quotes}>
                  {c.violations.map((v, i) => (
                    <li key={`v${i}`}>
                      <code className={`${styles.code} ${styles.bad}`}>{v.rule}</code> “{v.quote}”
                    </li>
                  ))}
                  {c.unsupported.map((u, i) => (
                    <li key={`u${i}`}>
                      <code className={`${styles.code} ${styles.bad}`}>{t.unsupported}</code> “{u}”
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </Step>
      </ol>

      <footer className={styles.summary}>
        {debug.usage.length > 0 && (
          <span>
            {t.calls(debug.usage.length)} · {tok(totalTokens)}
          </span>
        )}
        {debug.errorKind && (
          <span className={styles.bad}>
            {t.error}: {debug.errorKind}
          </span>
        )}
      </footer>
    </section>
  );
}
