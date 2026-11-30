#!/bin/sh
# Regenerates falachemsex.sql.gz from the local Compose database. Run from the repo root after
# re-running the ingestion (python -m ingest), then commit the new file.
#
# Data only (no schema): on a fresh volume Postgres first runs the migrations
# (001_init.sql, 002_search.sql, 003_urls.sql) and then this file, so the schema always comes from the
# migrations. Contains the full text of the clinical team's material: private repo only.
set -eu
cd "$(dirname "$0")/../.."
docker compose exec -T db pg_dump -U falachemsex -d falachemsex \
  --data-only --no-owner --no-privileges \
  --table=documents --table=sections --table=chunks \
  | gzip -n -9 > backend/db-seed/falachemsex.sql.gz
ls -lh backend/db-seed/falachemsex.sql.gz
