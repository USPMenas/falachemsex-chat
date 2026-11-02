# FalaChemsex Chat — backend

FastAPI + PostgreSQL/pgvector.

**Status:** the knowledge base is ingested into Postgres. `/api/v1/chat` still returns a fixed reply.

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
  The migration in `app/db/migrations/` only runs automatically when the volume is empty.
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
