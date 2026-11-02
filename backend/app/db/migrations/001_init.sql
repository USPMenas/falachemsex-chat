-- FalaChemsex knowledge base. Applied automatically by the pgvector container on first start
-- (docker-entrypoint-initdb.d), or by hand: psql "$DATABASE_URL" -f app/db/migrations/001_init.sql

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS documents (
    id            text PRIMARY KEY,                -- e.g. 'ebook', 'interacoes'
    title         text NOT NULL,
    source        text NOT NULL,                   -- e.g. 'Equipe FalaChemsex'
    year          integer,
    version       text,
    content_hash  text NOT NULL,                   -- skip re-ingestion when unchanged
    reviewed_at   date,
    approved      boolean NOT NULL DEFAULT false,  -- retrieval only reads approved documents
    updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Parent units (a substance entry, an interaction pair) used for parent expansion.
CREATE TABLE IF NOT EXISTS sections (
    id           text PRIMARY KEY,                 -- stable path slug, e.g. 'ebook/ghb'
    document_id  text NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    path         text[] NOT NULL,
    text         text NOT NULL
);

CREATE TABLE IF NOT EXISTS chunks (
    id               text PRIMARY KEY,             -- e.g. 'ebook/ghb/dicas-de-reducao-de-danos'
    document_id      text NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    section_id       text NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
    parts            jsonb NOT NULL DEFAULT '[]',  -- [{kind, heading, text}]
    embed_text       text NOT NULL,                -- section path + text
    substances       text[] NOT NULL DEFAULT '{}',
    audience         text NOT NULL DEFAULT 'all'
                     CHECK (audience IN ('all', 'user', 'health-professional')),
    -- text-embedding-3-large (3072 dims). Left untyped so a model change doesn't need a migration;
    -- embedding_model records which model made each vector. ~300 chunks means exact search, no index
    -- (pgvector's HNSW/IVFFlat indexes cap at 2000 dims for `vector` anyway).
    embedding        vector,
    embedding_model  text,
    tsv              tsvector GENERATED ALWAYS AS (to_tsvector('portuguese', embed_text)) STORED
);

CREATE INDEX IF NOT EXISTS chunks_section_idx    ON chunks (section_id);
CREATE INDEX IF NOT EXISTS chunks_document_idx   ON chunks (document_id);
CREATE INDEX IF NOT EXISTS chunks_tsv_idx        ON chunks USING gin (tsv);
CREATE INDEX IF NOT EXISTS chunks_substances_idx ON chunks USING gin (substances);
