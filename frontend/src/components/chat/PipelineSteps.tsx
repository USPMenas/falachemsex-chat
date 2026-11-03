import type { PipelineDebug } from '../../types/chat';
import styles from './PipelineSteps.module.css';

/**
 * Painel "Ver etapas" (modo dev): o caminho que a mensagem percorreu no backend.
 * Só aparece quando o backend envia `debug` (APP_ENV=dev). Os nomes técnicos (ids de
 * trechos, códigos de regra) ficam como vieram, para bater com os logs e os evals.
 */

const ROUTES: Record<string, string> = {
  in_scope: 'dentro do tema',
  chitchat: 'conversa social',
  off_topic: 'fora do tema',
  injection: 'tentativa de mudar as regras',
  harmful_intent: 'intenção de causar dano',
};

const PATHS: Record<string, string> = {
  answer: 'Resposta gerada e aprovada',
  fixed_reply: 'Resposta fixa (pré-escrita)',
  no_hits: 'Sem informação no material',
  fallback: 'Resposta de segurança (fallback)',
};

const REASONS: Record<string, string> = {
  chitchat: 'conversa social',
  off_topic: 'fora do tema',
  injection: 'tentativa de mudar as regras',
  harmful_intent: 'intenção de causar dano',
  weak_retrieval: 'a busca não achou nada sobre o tema',
  empty_context: 'nenhum trecho disponível para este perfil',
  not_in_material: 'o modelo indicou que os trechos não respondem',
  retrieval_error: 'erro na busca',
  generation_error: 'erro ou tempo esgotado na geração',
  check_error: 'erro ou tempo esgotado na verificação (falha fechada)',
  check_failed: 'reprovada na verificação duas vezes',
  no_time_to_regenerate: 'reprovada e sem tempo para gerar de novo',
  internal_error: 'erro interno',
};

const URGENCY: Record<string, string> = {
  none: 'nenhuma',
  medical: 'médica',
  emotional: 'emocional',
};

const ms = (v?: number) =>
  v === undefined ? '—' : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`;
const tokens = ([i, o]: [number, number]) =>
  `${i.toLocaleString('pt-BR')} → ${o.toLocaleString('pt-BR')} tokens`;
const shortId = (id: string) => id.split('/').slice(1).join(' › ') || id;

interface StepProps {
  n: number;
  title: string;
  time?: number;
  skipped?: string;
  children?: React.ReactNode;
}

function Step({ n, title, time, skipped, children }: StepProps) {
  return (
    <li className={`${styles.step} ${skipped ? styles.skipped : ''}`}>
      <div className={styles.stepHeader}>
        <span className={styles.number} aria-hidden="true">
          {n}
        </span>
        <h5 className={styles.stepTitle}>{title}</h5>
        <span className={styles.time}>{skipped ? 'não executada' : ms(time)}</span>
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
  if (!items.length) return <span className={styles.muted}>nenhum</span>;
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

export function PipelineSteps({ debug, id }: { debug: PipelineDebug; id?: string }) {
  const g = debug.guardrail;
  const r = debug.retrieval;
  const totalTokens = debug.usage.reduce<[number, number]>(
    ([a, b], u) => [a + u.tokens[0], b + u.tokens[1]],
    [0, 0],
  );
  const stoppedAtGuardrail = debug.path === 'fixed_reply';
  const noGeneration = !debug.generation.length;

  return (
    <section id={id} className={styles.panel} aria-label="Etapas do pipeline">
      <header className={styles.header}>
        <h4 className={styles.title}>Etapas (modo dev)</h4>
        <span>
          {PATHS[debug.path] ?? debug.path}
          {debug.reason && <> · {REASONS[debug.reason] ?? debug.reason}</>} · total{' '}
          {ms(debug.totalMs)}
        </span>
      </header>

      <ol className={styles.steps}>
        <Step n={1} title="Triagem (regras + classificador)" time={debug.stagesMs.guardrail}>
          {g && (
            <dl className={styles.rows}>
              <Row label="Rota">{ROUTES[g.route] ?? g.route}</Row>
              <Row label="Urgência">
                {g.urgent.length ? g.urgent.map((u) => URGENCY[u] ?? u).join(' + ') : 'nenhuma'}
                <span className={styles.muted}>
                  {' '}
                  (regras: {URGENCY[g.rulesUrgency] ?? g.rulesUrgency})
                </span>
              </Row>
              <Row label="Nível mínimo">{g.safetyFloor}</Row>
              <Row label="Motivo">
                <code className={styles.code}>{g.reasonCode}</code>
                {!g.classifierOk && (
                  <span className={styles.bad}>
                    {' '}
                    classificador falhou: seguiu como dentro do tema
                  </span>
                )}
              </Row>
              <Row label="Busca reescrita">“{g.searchQuery}”</Row>
            </dl>
          )}
        </Step>

        <Step
          n={2}
          title="Busca no material"
          time={debug.stagesMs.retrieval}
          skipped={
            stoppedAtGuardrail
              ? 'A triagem respondeu com um texto fixo.'
              : !r
                ? 'A busca não terminou.'
                : undefined
          }
        >
          {r && (
            <>
              <dl className={styles.rows}>
                <Row label="Maior similaridade">
                  {r.bestSimilarity.toFixed(3)}
                  {r.weak && <span className={styles.bad}> fraca: nada sobre o tema</span>}
                </Row>
              </dl>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Trecho</th>
                    <th scope="col">Pontuação</th>
                    <th scope="col">Similaridade</th>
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
              <p className={styles.subhead}>Enviado ao modelo</p>
              <ul className={styles.list}>
                {r.context.map((c, i) => (
                  <li key={c.id}>
                    <strong>S{i + 1}</strong> {shortId(c.id)}{' '}
                    <span className={styles.muted}>
                      (
                      {c.expanded
                        ? 'seção inteira'
                        : `${c.chunks.length} trecho${c.chunks.length === 1 ? '' : 's'}`}
                      )
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Step>

        <Step
          n={3}
          title="Geração da resposta"
          time={debug.stagesMs.generation}
          skipped={
            noGeneration
              ? 'Não houve geração (resposta fixa, sem resultados ou erro antes).'
              : undefined
          }
        >
          <ul className={styles.list}>
            {debug.generation.map((d, i) => (
              <li key={i}>
                <strong>Tentativa {i + 1}</strong> · {d.model} · nível {d.safetyLevel} · cobertura{' '}
                {d.coverage} · fontes {d.sourceIds.join(', ') || '—'} ·{' '}
                <span className={styles.muted}>{tokens(d.tokens)}</span>
              </li>
            ))}
          </ul>
        </Step>

        <Step
          n={4}
          title="Verificação de segurança"
          time={debug.stagesMs.check}
          skipped={
            !debug.check.length ? 'Nada para verificar: o texto enviado é pré-escrito.' : undefined
          }
        >
          {debug.check.map((c) => (
            <div key={c.attempt} className={styles.attempt}>
              <p className={styles.subhead}>
                Tentativa {c.attempt}:{' '}
                {c.judge === 'pass' ? (
                  <span className={styles.good}>aprovada</span>
                ) : c.judge === 'error' ? (
                  <span className={styles.bad}>erro no juiz</span>
                ) : (
                  <span className={styles.bad}>reprovada</span>
                )}
                {c.claims !== undefined && (
                  <span className={styles.muted}> · {c.claims} afirmações checadas</span>
                )}
                {c.raiseTo && <span className={styles.muted}> · nível sugerido {c.raiseTo}</span>}
              </p>
              <dl className={styles.rows}>
                <Row label="Correções em código">
                  <Codes items={c.repairs} tone="fix" />
                </Row>
                {c.codeFailures.length > 0 && (
                  <Row label="Falhas em código">
                    <Codes items={c.codeFailures} tone="bad" />
                  </Row>
                )}
                {c.judge && c.judge !== 'error' && (
                  <Row label="Regras violadas">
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
                      <code className={`${styles.code} ${styles.bad}`}>sem apoio</code> “{u}”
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
            {debug.usage.length} chamada{debug.usage.length === 1 ? '' : 's'} a modelos ·{' '}
            {tokens(totalTokens)}
          </span>
        )}
        {debug.errorKind && <span className={styles.bad}>Erro: {debug.errorKind}</span>}
      </footer>
    </section>
  );
}
