# FalaChemsex Chat — backend

FastAPI + PostgreSQL/pgvector. Design and build order: [docs/BACKEND_PLAN.md](../docs/BACKEND_PLAN.md).

**Status:** step 1 (skeleton). `/api/v1/chat` validates the request and returns a fixed reply in the contract shape.

## Run locally

Requires Docker (Engine is enough, no Docker Desktop).

```bash
cp backend/.env.example backend/.env     # once; add OPENAI_API_KEY from step 2 on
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
