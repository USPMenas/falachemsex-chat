-- Links to the source, shown in the chat's source list. Runs after 002 on a fresh volume; on an
-- existing database apply it by hand:
--   docker compose exec -T db psql -U falachemsex -d falachemsex < backend/app/db/migrations/003_urls.sql
-- then reload: uv run python -m ingest --force

-- Where the document can be read (a public PDF, the site), when there is one.
ALTER TABLE documents ADD COLUMN IF NOT EXISTS url text;
-- A more precise link for a section (the site page it came from); falls back to the document's.
ALTER TABLE sections ADD COLUMN IF NOT EXISTS url text;
