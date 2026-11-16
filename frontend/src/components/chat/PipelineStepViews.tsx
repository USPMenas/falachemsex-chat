import type { Message, PipelineDebug } from '../../types/chat';
import { MarkdownContent } from './MarkdownContent';
import { ChecksExplain, TriageExplain } from './PipelineExplain';
import { judgeModels } from './pipelineExplain';
import { label, ms, tokens } from './pipelineLabels';
import { useT } from '../../i18n';
import styles from './PipelineViewer.module.css';

/** Uma tela por etapa do modo apresentação: a entrada e o que cada modelo respondeu. */

type View = { debug: PipelineDebug };

function Card({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={styles.card}>
      <header className={styles.cardHeader}>
        <h4 className={styles.cardTitle}>{title}</h4>
        {aside && <span className={styles.cardAside}>{aside}</span>}
      </header>
      {children}
    </section>
  );
}

function Explain({ children }: { children: React.ReactNode }) {
  return <p className={styles.explain}>{children}</p>;
}

function Level({ value }: { value?: string }) {
  const levels = useT().pipeline.levels;
  if (!value) return <span className={styles.muted}>—</span>;
  return (
    <span className={`${styles.level} ${styles[`lv_${value}`] ?? ''}`}>{label(levels, value)}</span>
  );
}

function sourceTitle(debug: PipelineDebug, sid: string): string | undefined {
  const i = Number(sid.replace(/^S/, '')) - 1;
  const c = debug.retrieval?.context[i];
  return c ? (c.title ?? c.id) : undefined;
}

/* 0. Pergunta ------------------------------------------------------------------------------ */

export function QuestionView({ debug }: View) {
  const t = useT();
  const v = t.pipeline.views;
  const profile = debug.profile as 'user' | 'health-professional' | undefined;
  return (
    <>
      <Explain>{v.questionExplain}</Explain>
      <blockquote className={styles.question}>{debug.question ?? v.questionMissing}</blockquote>
      {profile && t.profile.options[profile] && (
        <p className={styles.muted}>
          {v.profile}: {t.profile.options[profile].label}
          {debug.language && (
            <>
              {' '}
              · {v.language}: {label(t.pipeline.languages, debug.language)}
            </>
          )}
        </p>
      )}
    </>
  );
}

/* 1. Triagem ------------------------------------------------------------------------------- */

export function GuardrailView({ debug }: View) {
  const p = useT().pipeline;
  const v = p.views;
  const g = debug.guardrail;
  if (!g) return <Explain>{v.guardrailNoData}</Explain>;
  const c = g.classifierOutput;
  const rewritten = debug.question && g.searchQuery.trim() !== debug.question.trim();
  return (
    <>
      <TriageExplain debug={debug} />
      <Explain>{v.guardrailExplain}</Explain>
      <div className={styles.columns}>
        <Card title={v.rulesCard} aside="< 1 ms">
          <p>
            {v.urgency}: <strong>{label(p.urgency, g.rulesUrgency)}</strong>
          </p>
          {g.rulesPattern ? (
            <p>
              {v.matchedPattern}: <code className={styles.code}>{g.rulesPattern}</code>
            </p>
          ) : (
            <p className={styles.muted}>{v.noPattern}</p>
          )}
        </Card>
        <Card title={v.classifierCard} aside={[g.model, ms(g.ms)].filter(Boolean).join(' · ')}>
          {c ? (
            <>
              <dl className={styles.kv}>
                <dt>{v.route}</dt>
                <dd>{label(p.routes, c.route)}</dd>
                <dt>{v.urgency}</dt>
                <dd>{label(p.urgency, c.urgency)}</dd>
                <dt>{v.attention}</dt>
                <dd>{c.attention ? v.attentionYes : v.no}</dd>
                <dt>{v.reason}</dt>
                <dd>
                  <code className={styles.code}>{c.reasonCode}</code>
                </dd>
              </dl>
              <details className={styles.raw}>
                <summary>{v.rawJson}</summary>
                <pre>{JSON.stringify(c, null, 2)}</pre>
              </details>
            </>
          ) : (
            <p className={styles.bad}>{v.classifierFailed}</p>
          )}
        </Card>
      </div>
      <Card title={v.combinedCard}>
        <dl className={styles.kv}>
          <dt>{v.route}</dt>
          <dd>{label(p.routes, g.route)}</dd>
          <dt>{v.urgency}</dt>
          <dd>
            {g.urgent.length
              ? g.urgent.map((u) => label(p.urgency, u)).join(' + ')
              : label(p.urgency, 'none')}
            {g.urgent.length > 0 && <span className={styles.muted}> · {v.neverBlocked}</span>}
          </dd>
          <dt>{v.minLevel}</dt>
          <dd>
            <Level value={g.safetyFloor} />
          </dd>
          <dt>{v.search}</dt>
          <dd>
            “{g.searchQuery}”{rewritten && <span className={styles.muted}> {v.rewritten}</span>}
          </dd>
        </dl>
      </Card>
    </>
  );
}

/* 2. Busca --------------------------------------------------------------------------------- */

export function RetrievalView({ debug }: View) {
  const t = useT();
  const v = t.pipeline.views;
  const r = debug.retrieval;
  if (!r) {
    return (
      <Explain>{debug.path === 'fixed_reply' ? v.noRetrievalFixed : v.noRetrievalError}</Explain>
    );
  }
  const maxScore = Math.max(...r.hits.map((h) => h.score), 0) || 1;
  const rank = (n?: number) => (n ? v.rank(n) : '—');
  return (
    <>
      <Explain>{v.retrievalExplain}</Explain>
      <p>
        {v.substances}:{' '}
        {r.substances.strong.length || r.substances.slang.length ? (
          <>
            {r.substances.strong.map((s) => (
              <span key={s} className={styles.chip}>
                {s}
              </span>
            ))}
            {r.substances.slang.map((s) => (
              <span key={s} className={`${styles.chip} ${styles.chipSoft}`}>
                {s} {v.slang}
              </span>
            ))}
          </>
        ) : (
          <span className={styles.muted}>{v.noneFem}</span>
        )}
        <span className={styles.muted}> · {v.bestSimilarity(r.bestSimilarity.toFixed(3))}</span>
        {r.weak && <span className={styles.bad}> · {v.weak}</span>}
      </p>
      <Card title={v.rankingCard} aside={v.best(r.hits.length)}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">{v.headers.excerpt}</th>
                <th scope="col">{v.headers.meaning}</th>
                <th scope="col">{v.headers.words}</th>
                <th scope="col">{v.headers.substance}</th>
                <th scope="col">{v.headers.score}</th>
              </tr>
            </thead>
            <tbody>
              {r.hits.map((h, i) => (
                <tr key={h.id}>
                  <td>{i + 1}</td>
                  <td>
                    <code className={styles.code}>{h.id}</code>
                  </td>
                  <td>{rank(h.ranks.vector)}</td>
                  <td>{rank(h.ranks.text)}</td>
                  <td>{rank(h.ranks.substance)}</td>
                  <td className={styles.nowrap}>
                    <span className={styles.scoreBar} aria-hidden="true">
                      <span style={{ width: `${(100 * h.score) / maxScore}%` }} />
                    </span>
                    {h.score.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title={v.sentCard} aside={v.sentAside}>
        <ol className={styles.sources}>
          {r.context.map((c, i) => (
            <li key={c.id}>
              <details>
                <summary>
                  <strong>S{i + 1}</strong> {c.title ?? c.id}{' '}
                  <span className={styles.muted}>
                    · {c.document}
                    {c.chars !== undefined && <> · {v.chars(c.chars.toLocaleString(t.locale))}</>}
                    {c.expanded ? ` · ${v.wholeSection}` : ''}
                  </span>
                </summary>
                {c.text ? (
                  <div className={styles.excerpt} lang="pt-BR">
                    <MarkdownContent content={c.text} />
                  </div>
                ) : null}
              </details>
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}

/* 3. Geração ------------------------------------------------------------------------------- */

export function GenerationView({ debug }: View) {
  const t = useT();
  const p = t.pipeline;
  const v = p.views;
  if (!debug.generation.length) {
    return (
      <Explain>{v.noGeneration(p.reasons[debug.reason] ?? label(p.paths, debug.path))}</Explain>
    );
  }
  return (
    <>
      <Explain>{v.generationExplain}</Explain>
      {debug.generation.map((g) => (
        <Card
          key={g.attempt}
          title={v.attempt(g.attempt)}
          aside={[g.model, ms(g.ms), tokens(g.tokens, t.locale, p.tokens)].join(' · ')}
        >
          {g.feedback.length > 0 && (
            <div className={styles.feedback}>
              <p className={styles.feedbackTitle}>{v.correction}</p>
              <ul>
                {g.feedback.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          )}
          <dl className={styles.kvInline}>
            <dt>{v.level}</dt>
            <dd>
              <Level value={g.safetyLevel} />
            </dd>
            <dt>{v.coverage}</dt>
            <dd>{label(p.coverage, g.coverage)}</dd>
            <dt>{v.sources}</dt>
            <dd>
              {g.sourceIds.length
                ? g.sourceIds.map((s) => (
                    <span key={s} className={styles.chip} title={sourceTitle(debug, s)}>
                      {s}
                    </span>
                  ))
                : '—'}
            </dd>
          </dl>
          <div className={styles.draft}>
            <MarkdownContent content={g.content} />
          </div>
          {g.prompt.length > 0 && (
            <details className={styles.raw}>
              <summary>{v.prompt(g.prompt.length)}</summary>
              {g.prompt.map((m, i) => (
                <div key={i}>
                  <p className={styles.promptRole}>{m.role === 'system' ? v.system : v.user}</p>
                  <pre>{m.content}</pre>
                </div>
              ))}
            </details>
          )}
        </Card>
      ))}
    </>
  );
}

/* 4. Verificação --------------------------------------------------------------------------- */

function supportClass(support: string) {
  if (/^S\d+$/.test(support)) return styles.supSource;
  if (support === 'allowlist' || support === 'question') return styles.supAllow;
  return styles.supNone;
}

export function CheckView({ debug }: View) {
  const p = useT().pipeline;
  const v = p.views;
  if (!debug.check.length) {
    return <Explain>{v.nothingToCheck}</Explain>;
  }
  return (
    <>
      <Explain>{v.checkExplain}</Explain>
      <ChecksExplain debug={debug} />
      <p className={styles.caption}>{v.techDetails}</p>
      {debug.check.map((c, index) => {
        const model = judgeModels(debug)[index];
        const counts = { source: 0, allow: 0, question: 0, none: 0 };
        for (const cl of c.claimList) {
          if (/^S\d+$/.test(cl.support)) counts.source++;
          else if (cl.support === 'allowlist') counts.allow++;
          else if (cl.support === 'question') counts.question++;
          else counts.none++;
        }
        const verdict =
          c.judge === 'pass'
            ? v.verdicts.pass
            : c.judge === 'error'
              ? v.verdicts.error
              : v.verdicts.fail;
        return (
          <Card
            key={c.attempt}
            title={v.attemptVerdict(c.attempt, verdict)}
            aside={[model && v.judgeAside(model), ms(c.ms)].filter(Boolean).join(' · ')}
          >
            <p>
              {v.codeRepairs}:{' '}
              {c.repairs.length ? (
                c.repairs.map((r) => (
                  <code key={r} className={styles.code}>
                    {r}
                  </code>
                ))
              ) : (
                <span className={styles.muted}>{v.noneFem}</span>
              )}
              {c.codeFailures.map((f) => (
                <code key={f} className={`${styles.code} ${styles.bad}`}>
                  {f}
                </code>
              ))}
            </p>
            {c.claimList.length > 0 && (
              <>
                <p className={styles.caption}>
                  {v.claims}: {v.withSource(counts.source)} · {v.noSourceNeeded(counts.allow)} ·{' '}
                  {counts.question > 0 && <>{v.repeating(counts.question)} · </>}
                  <span className={counts.none ? styles.bad : undefined}>
                    {v.unsupportedCount(counts.none)}
                  </span>
                </p>
                <ul className={styles.claims}>
                  {c.claimList.map((cl, i) => (
                    <li key={i}>
                      <span
                        className={`${styles.support} ${supportClass(cl.support)}`}
                        title={sourceTitle(debug, cl.support)}
                      >
                        {cl.support === 'allowlist'
                          ? v.support.allowlist
                          : cl.support === 'question'
                            ? v.support.question
                            : cl.support === 'unsupported'
                              ? v.support.unsupported
                              : cl.support}
                      </span>
                      {cl.claim}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        );
      })}
    </>
  );
}

/* 5. Resposta ------------------------------------------------------------------------------ */

export function AnswerView({ debug, message }: View & { message: Message }) {
  const t = useT();
  const p = t.pipeline;
  const v = p.views;
  const lastGen = debug.generation.at(-1);
  const lastCheck = debug.check.at(-1);
  const totalTokens = debug.usage.reduce<[number, number]>(
    ([a, b], u) => [a + u.tokens[0], b + u.tokens[1]],
    [0, 0],
  );
  const ladder = [
    { label: v.ladderSteps.guardrail, value: debug.guardrail?.safetyFloor },
    { label: v.ladderSteps.model, value: lastGen?.safetyLevel },
    { label: v.ladderSteps.judge, value: lastCheck?.raiseTo },
    { label: v.ladderSteps.final, value: message.safetyLevel },
  ];
  return (
    <>
      <Explain>
        {label(p.paths, debug.path)}
        {debug.reason && <> ({label(p.reasons, debug.reason)})</>}. {v.answerExplain}
      </Explain>
      <ol className={styles.ladder} aria-label={v.ladder}>
        {ladder.map((l) => (
          <li key={l.label}>
            <span className={styles.ladderLabel}>{l.label}</span>
            <Level value={l.value} />
          </li>
        ))}
      </ol>
      <Card
        title={v.sentAnswer}
        aside={`${p.panel.calls(debug.usage.length)} · ${tokens(totalTokens, t.locale, p.tokens)} · ${ms(debug.totalMs)}`}
      >
        <div className={styles.draft}>
          <MarkdownContent content={message.content} />
        </div>
      </Card>
    </>
  );
}
