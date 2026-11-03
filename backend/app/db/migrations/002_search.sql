-- Search support. Runs after 001 on a fresh volume; on an existing database apply it by hand:
--   docker compose exec -T db psql -U falachemsex -d falachemsex < backend/app/db/migrations/002_search.sql
-- then reload the chunks once: uv run python -m ingest --force

-- Accent-insensitive full-text search: users type "cocaina", "alcool", "lanca perfume".
CREATE EXTENSION IF NOT EXISTS unaccent;

-- unaccent() is only STABLE; a generated column needs an IMMUTABLE function.
CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
    AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;

ALTER TABLE chunks DROP COLUMN IF EXISTS tsv;
ALTER TABLE chunks ADD COLUMN tsv tsvector
    GENERATED ALWAYS AS (to_tsvector('portuguese', f_unaccent(embed_text))) STORED;
CREATE INDEX IF NOT EXISTS chunks_tsv_idx ON chunks USING gin (tsv);

-- Reading order inside a document, so an expanded section keeps its chunks in order.
ALTER TABLE chunks ADD COLUMN IF NOT EXISTS ord integer NOT NULL DEFAULT 0;
