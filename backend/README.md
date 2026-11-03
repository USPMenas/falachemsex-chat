# FalaChemsex Chat — backend

FastAPI + PostgreSQL/pgvector.

**Status:** `/api/v1/chat` runs the full pipeline: input guardrail → retrieval → grounded
generation → output check → response with citations.

## Run locally

Requires Docker (Engine is enough, no Docker Desktop).

```bash
cp backend/.env.example backend/.env     # once; then add OPENAI_API_KEY
docker compose up -d --build             # repo root: db + api + frontend
```

| Service | URL | Notes |
| --- | --- | --- |
| `frontend` | http://localhost:5173 | Vite dev server, already pointed at the API |
| `api` | http://localhost:8000 | Reloads on changes in `backend/app/`. Swagger at `/docs` |
| `db` | `localhost:5432` | pgvector Postgres, user/password/db `falachemsex` |

Check: `curl localhost:8000/api/v1/health` returns `{"status":"ok","db":true,"chunks":0,...}`.

- Logs: `docker compose logs -f api`
- Stop: `docker compose down` (keeps the data). Reset the database: `docker compose down -v`.
  The migrations in `app/db/migrations/` only run automatically when the volume is empty. On an
  existing database, apply a new one by hand, e.g.
  `docker compose exec -T db psql -U falachemsex -d falachemsex < backend/app/db/migrations/002_search.sql`,
  then `uv run python -m ingest --force`.
- After changing `pyproject.toml`/`uv.lock`: `docker compose up -d --build api`.
- The frontend container installs its own `node_modules` (in a volume) and reinstalls when
  `package-lock.json` changes. First start takes a minute.

Without Docker for the API (database still in Compose): `docker compose up -d db`, then
`cd backend && uv sync && uv run uvicorn app.main:app --port 8000 --no-access-log`.

## Ingestion

The clinical team's `.docx` files go in `context/` at the repo root (never committed). Run on the
host, with the database up (`docker compose up -d db`) and `OPENAI_API_KEY` in `backend/.env`:

```bash
cd backend
uv run python -m ingest --dry-run    # no API calls, no database: Markdown, chunks and report only
uv run python -m ingest              # + embeddings and load into Postgres
uv run python -m ingest --only ebook --force
```

| Output (in `knowledge/`, gitignored) | |
| --- | --- |
| `<id>.md` | The converted document |
| `<id>.chunks.jsonl` | Every chunk: id, parts, substances, `embed_text` |
| `report.md` | Verify result, removals, heading tree, chunk sizes, substance tagging, dropped images |
| `embeddings-cache.jsonl` | Embeddings by hash(model, dimensions, text): a rerun only pays for what changed |

- The run fails, and loads nothing, if Verify finds a word that went missing or was added without a rule explaining it.
- A document whose content (texts, metadata, embedding model) didn't change is skipped; `--force` reloads it.
- What to edit: structure rules in `ingest/rules/`, one-off fixes in `ingest/overrides.yaml`,
  document metadata in `ingest/documents.yaml`, substance names in `config/synonyms.yaml`.

## Retrieval

`app/pipeline/retrieval/`: `retrieve(question, profile)` returns the ranked hits and the context
sections the model will read.

- **Search** (`search.py`): three rankings fused with Reciprocal Rank Fusion: embedding
  similarity, Postgres full-text search (chunks containing every word of the question, accents
  ignored), and the substances named in the question (`config/synonyms.yaml`; the exact pair first
  for "álcool com GHB", the substance's own entry first for "tramadol"; slang like "bala" or "G"
  counts half).
- **Context** (`context.py`): hits grouped by section; two hits in one section bring in the
  whole section; the `user` profile never receives the clinical parts of the interaction pairs
  (differential diagnoses, clinical management, technical summary).
- **"No hits"**: only off-topic questions are flagged (best similarity under 0.30 and no
  substance named). On-topic questions the material doesn't answer look like answerable ones to
  retrieval, so answer generation has to notice them.

Eval (needs the database and `OPENAI_API_KEY`; question embeddings are cached):

```bash
cd backend
uv run python tests/evals/run_evals.py             # hit@k / MRR by tag, misses, "no hits" check
uv run python tests/evals/run_evals.py --compare   # + vector only, and each signal removed
uv run python tests/evals/run_evals.py --q "misturei G com bala"   # one question, hits and context
```

Questions and expected chunks are in `tests/evals/retrieval.yaml`. Rerun the eval after changing
the rules, `synonyms.yaml` or the embedding model.

## Input guardrail

`app/pipeline/guardrail/`: `run_guardrail(message, history)` decides the **route** (what to do
with the message) and the **urgency** (whether the 192 / 188 alert is required).

- **Rules** (`rules.py`, patterns in `config/urgency_patterns.yaml`): regular expressions on the
  normalized message. They can only raise urgency.
- **Classifier** (`classifier.py`, prompt in `config/prompts/classifier.md`): one call to
  `CLASSIFIER_MODEL` returns route, urgency, attention, the standalone search query (follow-ups
  like "e com benzo?" are rewritten with the history) and a reason code from a closed list.
- **Combine** (`combine.py`): any urgency continues to retrieval, whatever the route. Otherwise
  chitchat / off-topic / injection / harmful intent get their reply from `config/fixed_replies.yaml`.
  If the classifier fails or times out (4 s), the message continues as in scope with the rules'
  urgency.

Eval (needs `OPENAI_API_KEY`, no database):

```bash
uv run python tests/evals/run_guardrail_eval.py              # 72 labeled messages
uv run python tests/evals/run_guardrail_eval.py --model gpt-5.4-nano --repeat 3
```

It fails if an urgent message is missed or more than 2 in-scope messages would be refused.

## Generation and the pipeline

`app/pipeline/orchestrator.py` runs the stages under the 35 s deadline (`app/pipeline/budget.py`):

| Path | When | Reply |
| --- | --- | --- |
| `fixed_reply` | Guardrail route chitchat / off-topic / injection / harmful intent (and not urgent) | `config/fixed_replies.yaml` |
| `no_hits` | Retrieval finds nothing on topic, or the model says the excerpts don't cover the question | `no_hits` (urgent: the urgent fallback) |
| `fallback` | Retrieval, generation or any other stage fails or times out | `fallback` / `fallback_urgent_*` |
| `answer` | Otherwise | The model's answer, with citations |

Every path is an HTTP 200, and the safety level only goes up.

- **Prompt** (`app/pipeline/generation/prompts.py`): `config/prompts/base.md` + the profile block
  (`profile_user.md` / `profile_professional.md`) as the system message; the excerpts `[S1]…`, the
  triage flag, the history and the question as one user message, with history and question
  inside delimited blocks as data.
- **Output** (`generate.py`): strict JSON `{content, safetyLevel, sourceIds, coverage}`;
  `sourceIds` can only be the ids sent. `coverage: "none"` → the `no_hits` reply.
- **Citations** (`citations.py`): one per cited section, "Document › Entry"; `reviewedAt` is the
  oldest review date among the cited documents.

Try one question against the real pipeline (database + `OPENAI_API_KEY`):

```bash
uv run python tests/evals/ask.py "misturei G com bala, e agora?"
uv run python tests/evals/ask.py "e com benzo?" --history "GHB com álcool é perigoso?"
uv run python tests/evals/ask.py "manejo de intoxicação por GHB" --profile health-professional --json
```

## Output check

`app/pipeline/check/`: no model text reaches the person without passing it.

- **Code checks** (`code_checks.py`): repair HTML, inline `[S1]` marks, invalid citations and a
  missing 192 / 188 alert (the standard alert from `fixed_replies.yaml` goes on top). A prompt
  leak or an answer without citations can't be repaired: it is regenerated.
- **Judge** (`judge.py`, `config/judge_checklist.yaml`, `config/prompts/judge.md`): one call to
  `JUDGE_MODEL` answers a yes-means-violation checklist (made-up doses, encouraging use, diagnosis,
  clinical recommendations for `user`, minimized risks, false capabilities, off-role, not pt-BR),
  quoting the offending sentence, and marks every factual claim with its excerpt, the allowlist
  (emergency contacts, "procure um serviço de saúde", the chat's disclaimers) or `unsupported`.
  Any yes or unsupported claim fails the answer.
- **On failure**: regenerate once with the problems as feedback, if at least 18 s of the 35 s
  deadline are left; a second failure gives the fallback. A judge error or timeout gives the
  fallback straight away (fail closed). The judge can only raise the safety level.

Eval (database + `OPENAI_API_KEY`; about 2 minutes, a few cents):

```bash
uv run python tests/evals/run_answers_eval.py                    # 21 questions, both profiles
uv run python tests/evals/run_answers_eval.py --rejudge gpt-5.5  # + an independent second judge
```

## Tests

```bash
cd backend
uv run pytest
```

Unit tests need neither the database nor an API key.

## API

| Endpoint | |
| --- | --- |
| `POST /api/v1/chat` | Contract in [docs/INTEGRACAO_RAG.md](../docs/INTEGRACAO_RAG.md) |
| `GET /api/v1/health` | DB reachable, chunk count, embedding model |
| `GET /docs` | Swagger UI (only with `APP_ENV=dev`) |

Invalid requests get `422 {"error":"invalid_request"}` (`413` for bodies over 64 KB), with no validation details.
