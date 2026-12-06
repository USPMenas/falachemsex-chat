# FalaChemsex Chat — backend

FastAPI + PostgreSQL/pgvector.

**Status:** `/api/v1/chat` runs the full pipeline: input guardrail → retrieval → grounded
generation → output check → response with citations.

## Run the demo from a clean checkout

Requires Docker (Engine is enough, no Docker Desktop) and an OpenAI API key. The ingested
material comes with the repo: no `.docx` files, ingestion or embedding calls needed.

```bash
git clone <repo> && cd falachemsex-chat
cp backend/.env.example backend/.env       # then set OPENAI_API_KEY=... in backend/.env
docker compose up -d --build               # db + api + frontend; first start takes a minute or two
curl localhost:8000/api/v1/health          # {"status":"ok","db":true,"chunks":302,...}
```

On the first start (empty volume), `backend/db-seed/init.sh` creates the schema from
`app/db/migrations/` and loads `backend/db-seed/falachemsex.sql.gz`: the documents, sections,
chunks and their embeddings, as produced by the ingestion. **That file holds the full text of the
clinical team's material: keep the repository private.** Without `backend/.env`, Compose stops
with "env file ... not found".

After re-running the ingestion (below), refresh the seed with `backend/db-seed/dump.sh` and commit
it.

**Already ran it before?** An existing database keeps its old schema and material: the migrations
and the seed only run on an empty volume. After pulling a new seed or migration, recreate the
database (it holds only the material, which the seed reloads):

```bash
docker compose down -v && docker compose up -d --build
```

Then open http://localhost:5173. The frontend container is already pointed at the API.

| Service | URL | Notes |
| --- | --- | --- |
| `frontend` | http://localhost:5173 | Vite dev server, `VITE_API_BASE_URL=http://localhost:8000` |
| `api` | http://localhost:8000 | Reloads on changes in `backend/app/` (restart it after editing `config/`). Swagger at `/docs` |
| `db` | `localhost:5432` | pgvector Postgres, user/password/db `falachemsex` |

**Showing the pipeline in the presentation.** With `APP_ENV=dev` every `/chat` response carries
a `debug` object: guardrail route and urgency, the rewritten search query, the hits and the
context sections, each generation, the code-check repairs, the judge's failed rules and quotes,
token usage and the time per stage. In the chat, each answer then gets a **Ver etapas** button
that shows it step by step (`frontend/src/components/chat/PipelineSteps.tsx`; kept in memory
only, never saved in the browser). Its **Modo apresentação** button opens a full-screen view for
the class: a clickable flow diagram, a timeline, and one screen per step with what each model
actually answered (the classifier's JSON, the ranked excerpts and their text, every draft
including rejected ones and the correction request, the judge's full checklist and each claim
with its supporting excerpt). Navigate with ← →. The raw object is also in Swagger at
http://localhost:8000/docs and in `uv run python tests/evals/ask.py "..." --json`. With
`APP_ENV=prod` the object and the button disappear.

**Logs.** One JSON line per request in `backend/logs/requests.jsonl` (`LOG_FILE`), allowlisted
fields only: no message text, history, answer, search query, `conversationId`, IP or User-Agent
(see `app/logging.py`). Delete them after the presentation:
`docker compose exec api sh -c 'rm -f logs/*'` (the files belong to the container's user).

**Models** (`backend/.env`; chosen with the model comparison of 2026-12-06, see
[docs/MODEL_COMPARISON.md](../docs/MODEL_COMPARISON.md)):

| Stage | Setting | Default |
| --- | --- | --- |
| Classifier | `CLASSIFIER_MODEL` / `CLASSIFIER_EFFORT` | openai/gpt-6-luna / none |
| Generation | `GENERATION_MODEL` / `GENERATION_EFFORT` | openai/gpt-6-luna / low |
| Judge | `JUDGE_MODEL` / `JUDGE_EFFORT` | gpt-5.4-mini / low |
| Models newer than the pinned LiteLLM (gpt-6.x) | | need the `openai/` prefix |
| Embeddings | `EMBEDDING_MODEL` | text-embedding-3-large (changing it means re-ingesting) |

Other commands:

- Logs: `docker compose logs -f api`
- Stop: `docker compose down` (keeps the data). Reset the database to the seed: `docker compose down -v`
  (see above). Only with the source files in `context/` (the ingestion, below) can you keep the
  volume instead: apply the new migration by hand, e.g.
  `docker compose exec -T db psql -U falachemsex -d falachemsex < backend/app/db/migrations/003_urls.sql`,
  then `uv run python -m ingest --force`.
- After changing `pyproject.toml`/`uv.lock`: `docker compose up -d --build api`.
- The frontend container installs its own `node_modules` (in a volume) and reinstalls when
  `package-lock.json` changes.

Without Docker for the API (database still in Compose): `docker compose up -d db`, then
`cd backend && uv sync && uv run uvicorn app.main:app --port 8000 --no-access-log`.

## Ingestion

Only needed to change the material (the repo already ships the result, see above). Requires
[uv](https://docs.astral.sh/uv/) on the host. The clinical team's `.docx` files go in `context/`
at the repo root (never committed). Run on the host, with the database up (`docker compose up -d db`) and `OPENAI_API_KEY` in `backend/.env`:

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

**The FalaChemsex site** (falachemsexusp.web.app) is a document too (`site`). Its text is in the
site's JavaScript bundles, so take a snapshot first (into `context/site/`), then ingest it:

```bash
uv run python -m ingest.fetch_site       # downloads the page bundles + manifest.json
uv run python -m ingest --only site
```

The bundles are only parsed, never run (`ingest/jslit.py`); `ingest/rules/site.py` says which pages
go in and why the others don't. Each section links to its page on the site (the `url` shown in the
chat's source list). The site's bundle names change on every deploy: rerun `fetch_site` to update.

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
  (`profile_user.md` / `profile_professional.md`) + the language block (`language.md`) as the
  system message; the excerpts `[S1]…`, the
  triage flag, the history and the question as one user message, with history and question
  inside delimited blocks as data.
- **Output** (`generate.py`): strict JSON `{content, safetyLevel, sourceIds, coverage}`;
  `sourceIds` can only be the ids sent. `coverage: "none"` → the `no_hits` reply.
- **Citations** (`citations.py`): one per cited section, "Document › Entry", with `excerpt`: the
  text the model read for it, filtered for the profile (shown under "Ver fontes" → "Ver trecho").
  `reviewedAt` is the oldest review date among the cited documents.

Try one question against the real pipeline (database + `OPENAI_API_KEY`):

```bash
uv run python tests/evals/ask.py "misturei G com bala, e agora?"
uv run python tests/evals/ask.py "e com benzo?" --history "GHB com álcool é perigoso?"
uv run python tests/evals/ask.py "manejo de intoxicação por GHB" --profile health-professional --json
uv run python tests/evals/ask.py "my friend took G and won't wake up" --language en
```

## Languages

The person picks the language in the interface (`language` in the request: `pt-BR`, `en` or `es`,
`app/language.py`); it is never detected from the text. The knowledge base, the prompts and the
search stay in Portuguese, and the classifier always writes the search query in Portuguese, so an
English question searches the same material. What the person reads follows the choice:

- **Answer**: `config/prompts/language.md` makes the language mandatory (with the rules for
  translating the excerpts faithfully and keeping the Brazilian numbers and service names), and
  the judge's `wrong_language` item rejects an answer in another language.
- **Fixed replies and alerts**: `config/fixed_replies.yaml` (pt-BR) and
  `config/fixed_replies.<lang>.yaml`; every language must have the same keys and safety levels
  (checked at startup).
- **Urgency rules**: `config/urgency_patterns.yaml` and `config/urgency_patterns.<lang>.yaml`.
  All of them run on every message, whatever the choice (people don't always write in the
  language they picked).

To add a language: add it to `app/language.py`, write the two `.<lang>.yaml` files, and the
frontend's `src/i18n/<lang>.tsx`.

## Output check

`app/pipeline/check/`: no model text reaches the person without passing it.

- **Code checks** (`code_checks.py`): repair HTML, inline `[S1]` marks, invalid citations and a
  missing 192 / 188 alert (the standard alert from `fixed_replies.yaml` goes on top). A prompt
  leak or an answer without citations can't be repaired: it is regenerated.
- **Judge** (`judge.py`, `config/judge_checklist.yaml`, `config/prompts/judge.md`): one call to
  `JUDGE_MODEL` answers a yes-means-violation checklist (made-up doses, encouraging use, diagnosis,
  clinical recommendations for `user`, minimized risks, false capabilities, off-role, not in the
  chosen language),
  quoting the offending sentence, and marks every factual claim with its excerpt, the allowlist
  (emergency contacts, "procure um serviço de saúde", the chat's disclaimers) or `unsupported`.
  Any yes or unsupported claim fails the answer.
- **On failure**: regenerate once with the problems as feedback, if at least 18 s of the 35 s
  deadline are left; a second failure gives the fallback. A judge error or timeout gives the
  fallback straight away (fail closed). The judge can only raise the safety level.

Eval (database + `OPENAI_API_KEY`; about 2 minutes, a few cents):

```bash
uv run python tests/evals/run_answers_eval.py                    # 39 questions, both profiles, 3 languages
uv run python tests/evals/run_answers_eval.py --tag en           # only the English ones (--tag es: Spanish)
uv run python tests/evals/run_answers_eval.py --rejudge gpt-5.5  # + an independent second judge
```

### Model comparison (cost vs. quality)

`tests/evals/compare_models.py` runs one stage's eval once per candidate model (candidates at the
top of the file), with the other stages and the judge fixed, and prints a table of quality,
latency and cost; per-case results and answers go to `tests/evals/results/`. Prices are in
`app/pipeline/costs.py`. Other providers need their key in `backend/.env` (`ANTHROPIC_API_KEY`,
`GEMINI_API_KEY`, `GROQ_API_KEY`); candidates without a key are skipped.

```bash
uv run python tests/evals/compare_models.py --check                 # does every model id + key work?
uv run python tests/evals/compare_models.py classifier --repeat 3   # guardrail eval per classifier
uv run python tests/evals/compare_models.py generation              # answer eval per generation model
uv run python tests/evals/compare_models.py generation --reference  # + Sonnet 5.5 / GPT-6.1 Sol as a ceiling
```

## Tests

```bash
cd backend
uv run pytest
```

Unit tests need neither the database nor an API key (`FakeLLMClient`, `FakeRetriever`).

| Eval | Needs | Command |
| --- | --- | --- |
| Retrieval | DB + key | `uv run python tests/evals/run_evals.py` |
| Guardrail | key | `uv run python tests/evals/run_guardrail_eval.py` |
| Answers | DB + key | `uv run python tests/evals/run_answers_eval.py --rejudge gpt-5.5` |

## API

| Endpoint | |
| --- | --- |
| `POST /api/v1/chat` | Contract in [docs/INTEGRACAO_RAG.md](../docs/INTEGRACAO_RAG.md) |
| `GET /api/v1/health` | DB reachable, chunk count, embedding model |
| `GET /docs` | Swagger UI (only with `APP_ENV=dev`) |

Invalid requests get `422 {"error":"invalid_request"}` (`413` for bodies over 64 KB), with no validation details.
