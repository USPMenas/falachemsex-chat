#!/bin/sh
# First start of the Compose Postgres (empty volume only): create the schema from the
# migrations, in name order, then load the ingested material and its embeddings.
set -eu
run() { psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" "$@"; }
for f in /migrations/*.sql; do
  echo "init: $f"
  run -f "$f"
done
if [ -f /seed/falachemsex.sql.gz ]; then
  echo "init: loading seed"
  gunzip -c /seed/falachemsex.sql.gz | run --quiet
fi
