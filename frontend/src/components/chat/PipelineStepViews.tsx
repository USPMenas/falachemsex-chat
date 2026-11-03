import type { Message, PipelineDebug } from '../../types/chat';
import { profileLabel } from '../../data/profiles';
import { MarkdownContent } from './MarkdownContent';
import { COVERAGE, LEVELS, PATHS, REASONS, ROUTES, URGENCY, ms, tokens } from './pipelineLabels';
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
  if (!value) return <span className={styles.muted}>—</span>;
  return (
    <span className={`${styles.level} ${styles[`lv_${value}`] ?? ''}`}>
      {LEVELS[value] ?? value}
    </span>
  );
}

function sourceTitle(debug: PipelineDebug, sid: string): string | undefined {
  const i = Number(sid.replace(/^S/, '')) - 1;
  const c = debug.retrieval?.context[i];
  return c ? (c.title ?? c.id) : undefined;
}

/* 0. Pergunta ------------------------------------------------------------------------------ */

export function QuestionView({ debug }: View) {
  return (
    <>
      <Explain>
        A mensagem chega ao servidor com o perfil escolhido e um trecho recente da conversa. Nada
        disso é salvo: o servidor só registra dados técnicos.
      </Explain>
      <blockquote className={styles.question}>
        {debug.question ?? '(pergunta não disponível)'}
      </blockquote>
      {debug.profile && (
        <p className={styles.muted}>
          Perfil: {profileLabel(debug.profile as 'user' | 'health-professional')}
        </p>
      )}
    </>
  );
}

/* 1. Triagem ------------------------------------------------------------------------------- */

export function GuardrailView({ debug }: View) {
  const g = debug.guardrail;
  if (!g) return <Explain>A triagem não registrou dados.</Explain>;
  const c = g.classifierOutput;
  const rewritten = debug.question && g.searchQuery.trim() !== debug.question.trim();
  return (
    <>
      <Explain>
        Duas camadas olham a mensagem ao mesmo tempo. As <strong>regras</strong> são expressões
        fixas que só podem <em>aumentar</em> a urgência. O <strong>classificador</strong> é um
        modelo pequeno que decide a rota, a urgência e reescreve a pergunta para a busca.
      </Explain>
      <div className={styles.columns}>
        <Card title="Regras (determinísticas)" aside="< 1 ms">
          <p>
            Urgência: <strong>{URGENCY[g.rulesUrgency] ?? g.rulesUrgency}</strong>
          </p>
          {g.rulesPattern ? (
            <p>
              Padrão que casou: <code className={styles.code}>{g.rulesPattern}</code>
            </p>
          ) : (
            <p className={styles.muted}>Nenhum padrão de urgência casou.</p>
          )}
        </Card>
        <Card title="Classificador" aside={[g.model, ms(g.ms)].filter(Boolean).join(' · ')}>
          {c ? (
            <>
              <dl className={styles.kv}>
                <dt>Rota</dt>
                <dd>{ROUTES[c.route] ?? c.route}</dd>
                <dt>Urgência</dt>
                <dd>{URGENCY[c.urgency] ?? c.urgency}</dd>
                <dt>Atenção</dt>
                <dd>{c.attention ? 'sim (sensível ao tempo)' : 'não'}</dd>
                <dt>Motivo</dt>
                <dd>
                  <code className={styles.code}>{c.reasonCode}</code>
                </dd>
              </dl>
              <details className={styles.raw}>
                <summary>Resposta do modelo (JSON)</summary>
                <pre>{JSON.stringify(c, null, 2)}</pre>
              </details>
            </>
          ) : (
            <p className={styles.bad}>
              O classificador falhou ou passou do tempo: a mensagem seguiu como “dentro do tema”,
              com a urgência das regras.
            </p>
          )}
        </Card>
      </div>
      <Card title="Decisão combinada">
        <dl className={styles.kv}>
          <dt>Rota</dt>
          <dd>{ROUTES[g.route] ?? g.route}</dd>
          <dt>Urgência</dt>
          <dd>
            {g.urgent.length ? g.urgent.map((u) => URGENCY[u] ?? u).join(' + ') : 'nenhuma'}
            {g.urgent.length > 0 && <span className={styles.muted}> · nunca é bloqueada</span>}
          </dd>
          <dt>Nível mínimo</dt>
          <dd>
            <Level value={g.safetyFloor} />
          </dd>
          <dt>Busca</dt>
          <dd>
            “{g.searchQuery}”
            {rewritten && <span className={styles.muted}> (reescrita a partir da conversa)</span>}
          </dd>
        </dl>
      </Card>
    </>
  );
}

/* 2. Busca --------------------------------------------------------------------------------- */

export function RetrievalView({ debug }: View) {
  const r = debug.retrieval;
  if (!r) {
    return (
      <Explain>
        {debug.path === 'fixed_reply'
          ? 'A triagem respondeu com um texto pré-escrito: não houve busca.'
          : 'A busca não terminou (erro ou tempo esgotado).'}
      </Explain>
    );
  }
  const maxScore = Math.max(...r.hits.map((h) => h.score), 0) || 1;
  const rank = (v?: number) => (v ? `${v}º` : '—');
  return (
    <>
      <Explain>
        Três rankings dos trechos do material são combinados: <strong>semelhança de sentido</strong>{' '}
        (embeddings), <strong>palavras</strong> (busca textual do Postgres) e{' '}
        <strong>substâncias</strong> citadas na pergunta. Os melhores viram o contexto que o modelo
        lê.
      </Explain>
      <p>
        Substâncias na pergunta:{' '}
        {r.substances.strong.length || r.substances.slang.length ? (
          <>
            {r.substances.strong.map((s) => (
              <span key={s} className={styles.chip}>
                {s}
              </span>
            ))}
            {r.substances.slang.map((s) => (
              <span key={s} className={`${styles.chip} ${styles.chipSoft}`}>
                {s} (gíria)
              </span>
            ))}
          </>
        ) : (
          <span className={styles.muted}>nenhuma</span>
        )}
        <span className={styles.muted}> · maior semelhança {r.bestSimilarity.toFixed(3)}</span>
        {r.weak && <span className={styles.bad}> · fraca: nada sobre o tema</span>}
      </p>
      <Card title="Ranking combinado" aside={`${r.hits.length} melhores`}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Trecho</th>
                <th scope="col">Sentido</th>
                <th scope="col">Palavras</th>
                <th scope="col">Substância</th>
                <th scope="col">Pontuação final</th>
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
      <Card title="Trechos enviados ao modelo" aside="o que o modelo pode usar">
        <ol className={styles.sources}>
          {r.context.map((c, i) => (
            <li key={c.id}>
              <details>
                <summary>
                  <strong>S{i + 1}</strong> {c.title ?? c.id}{' '}
                  <span className={styles.muted}>
                    · {c.document} · {c.chars?.toLocaleString('pt-BR')} caracteres
                    {c.expanded ? ' · seção inteira' : ''}
                  </span>
                </summary>
                {c.text ? (
                  <div className={styles.excerpt}>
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
  if (!debug.generation.length) {
    return (
      <Explain>
        Não houve geração: {REASONS[debug.reason] ?? PATHS[debug.path] ?? debug.path}.
      </Explain>
    );
  }
  return (
    <>
      <Explain>
        O modelo recebe as regras (prompt base + perfil), os trechos S1…Sn, a triagem e a pergunta,
        e devolve um JSON: o texto, o nível de segurança, as fontes usadas e se os trechos cobrem a
        pergunta.
      </Explain>
      {debug.generation.map((g) => (
        <Card
          key={g.attempt}
          title={`Tentativa ${g.attempt}`}
          aside={[g.model, ms(g.ms), tokens(g.tokens)].join(' · ')}
        >
          {g.feedback.length > 0 && (
            <div className={styles.feedback}>
              <p className={styles.feedbackTitle}>Pedido de correção enviado ao modelo</p>
              <ul>
                {g.feedback.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          )}
          <dl className={styles.kvInline}>
            <dt>Nível</dt>
            <dd>
              <Level value={g.safetyLevel} />
            </dd>
            <dt>Cobertura</dt>
            <dd>{COVERAGE[g.coverage] ?? g.coverage}</dd>
            <dt>Fontes</dt>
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
              <summary>Prompt enviado ({g.prompt.length} mensagens)</summary>
              {g.prompt.map((m, i) => (
                <div key={i}>
                  <p className={styles.promptRole}>
                    {m.role === 'system' ? 'Sistema' : 'Usuário (montado pelo servidor)'}
                  </p>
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
  if (support === 'allowlist') return styles.supAllow;
  return styles.supNone;
}

export function CheckView({ debug }: View) {
  if (!debug.check.length) {
    return <Explain>Nada para verificar: o texto enviado é pré-escrito pela equipe.</Explain>;
  }
  return (
    <>
      <Explain>
        Primeiro o código corrige o que dá (HTML, citações, alerta 192/188). Depois um segundo
        modelo, o <strong>juiz</strong>, responde um checklist em que “sim” é sempre um problema, e
        confere cada afirmação contra os trechos. Qualquer problema reprova; a primeira reprovação
        gera uma reescrita.
      </Explain>
      {debug.check.map((c) => {
        const counts = { source: 0, allow: 0, none: 0 };
        for (const cl of c.claimList) {
          if (/^S\d+$/.test(cl.support)) counts.source++;
          else if (cl.support === 'allowlist') counts.allow++;
          else counts.none++;
        }
        const verdict =
          c.judge === 'pass' ? 'aprovada' : c.judge === 'error' ? 'erro no juiz' : 'reprovada';
        return (
          <Card key={c.attempt} title={`Tentativa ${c.attempt}: ${verdict}`} aside={ms(c.ms)}>
            <p>
              Correções em código:{' '}
              {c.repairs.length ? (
                c.repairs.map((r) => (
                  <code key={r} className={styles.code}>
                    {r}
                  </code>
                ))
              ) : (
                <span className={styles.muted}>nenhuma</span>
              )}
              {c.codeFailures.map((f) => (
                <code key={f} className={`${styles.code} ${styles.bad}`}>
                  {f}
                </code>
              ))}
            </p>
            {c.checklist.length > 0 && (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <caption className={styles.caption}>Checklist do juiz</caption>
                  <thead>
                    <tr>
                      <th scope="col">Resultado</th>
                      <th scope="col">Pergunta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.checklist.map((a) => (
                      <tr key={a.id} className={a.violation ? styles.rowBad : undefined}>
                        <td className={a.violation ? styles.bad : styles.good}>
                          {a.violation ? '✗ problema' : '✓ ok'}
                        </td>
                        <td>
                          {a.question}
                          {a.violation && a.quote && <p className={styles.quote}>“{a.quote}”</p>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {c.claimList.length > 0 && (
              <>
                <p className={styles.caption}>
                  Afirmações checadas: {counts.source} com trecho · {counts.allow} sem precisar de
                  fonte ·{' '}
                  <span className={counts.none ? styles.bad : undefined}>
                    {counts.none} sem apoio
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
                          ? 'sem fonte necessária'
                          : cl.support === 'unsupported'
                            ? 'sem apoio'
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
  const lastGen = debug.generation.at(-1);
  const lastCheck = debug.check.at(-1);
  const totalTokens = debug.usage.reduce<[number, number]>(
    ([a, b], u) => [a + u.tokens[0], b + u.tokens[1]],
    [0, 0],
  );
  const ladder = [
    { label: 'Triagem', value: debug.guardrail?.safetyFloor },
    { label: 'Modelo', value: lastGen?.safetyLevel },
    { label: 'Juiz', value: lastCheck?.raiseTo },
    { label: 'Final', value: message.safetyLevel },
  ];
  return (
    <>
      <Explain>
        {PATHS[debug.path] ?? debug.path}
        {debug.reason && <> ({REASONS[debug.reason] ?? debug.reason})</>}. O nível de segurança
        final é o maior entre as etapas: ele só sobe, nunca desce.
      </Explain>
      <ol className={styles.ladder} aria-label="Nível de segurança por etapa">
        {ladder.map((l) => (
          <li key={l.label}>
            <span className={styles.ladderLabel}>{l.label}</span>
            <Level value={l.value} />
          </li>
        ))}
      </ol>
      <Card
        title="Resposta enviada"
        aside={`${debug.usage.length} chamadas a modelos · ${tokens(totalTokens)} · ${ms(debug.totalMs)}`}
      >
        <div className={styles.draft}>
          <MarkdownContent content={message.content} />
        </div>
      </Card>
    </>
  );
}
