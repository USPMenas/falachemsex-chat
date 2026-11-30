"""Load: one transaction per document. Upsert `documents`, replace its `sections` and `chunks`.

A document whose content_hash is unchanged is skipped. The hash covers everything that ends up
in the database (metadata, sections, chunk texts, embedding model), not just the .docx, so a
change to the rules or to synonyms.yaml is loaded too.
"""

from __future__ import annotations

import hashlib
import json

import psycopg
from psycopg.types.json import Jsonb

from ingest.chunk import Chunk, Section


def content_hash(doc: dict, sections: list[Section], chunks: list[Chunk], model: str, dimensions: int | None) -> str:
    payload = {
        "doc": {k: doc.get(k) for k in ("id", "title", "source", "year", "reviewed_at", "approved", "version", "url")},
        "embedding": [model, dimensions],
        "sections": [[s.id, s.path, s.text, s.url] for s in sections],
        "chunks": [
            [c.id, c.section_id, [p.as_json() for p in c.parts], c.embed_text, c.substances, c.audience]
            for c in chunks
        ],
    }
    raw = json.dumps(payload, ensure_ascii=False, sort_keys=True, default=str)
    return "sha256:" + hashlib.sha256(raw.encode()).hexdigest()


def stored_hash(conn: psycopg.Connection, doc_id: str) -> str | None:
    row = conn.execute("SELECT content_hash FROM documents WHERE id = %s", (doc_id,)).fetchone()
    return row[0] if row else None


def _vector(vec: list[float]) -> str:
    return "[" + ",".join(f"{x:.7g}" for x in vec) + "]"


def load_document(
    conn: psycopg.Connection,
    doc: dict,
    sections: list[Section],
    chunks: list[Chunk],
    vectors: list[list[float]],
    *,
    model: str,
    hash_: str,
) -> None:
    assert len(vectors) == len(chunks)
    with conn.transaction():
        conn.execute(
            """
            INSERT INTO documents (id, title, source, year, version, content_hash, reviewed_at, approved, url, updated_at)
            VALUES (%(id)s, %(title)s, %(source)s, %(year)s, %(version)s, %(hash)s, %(reviewed_at)s, %(approved)s, %(url)s, now())
            ON CONFLICT (id) DO UPDATE SET
                title = EXCLUDED.title, source = EXCLUDED.source, year = EXCLUDED.year, url = EXCLUDED.url,
                version = EXCLUDED.version, content_hash = EXCLUDED.content_hash,
                reviewed_at = EXCLUDED.reviewed_at, approved = EXCLUDED.approved, updated_at = now()
            """,
            {
                "id": doc["id"],
                "title": doc["title"],
                "source": doc["source"],
                "year": doc.get("year"),
                "version": doc.get("version"),
                "hash": hash_,
                "reviewed_at": doc.get("reviewed_at"),
                "approved": bool(doc.get("approved", False)),
                "url": doc.get("url"),
            },
        )
        conn.execute("DELETE FROM chunks WHERE document_id = %s", (doc["id"],))
        conn.execute("DELETE FROM sections WHERE document_id = %s", (doc["id"],))
        with conn.cursor() as cur:
            cur.executemany(
                "INSERT INTO sections (id, document_id, path, text, url) VALUES (%s, %s, %s, %s, %s)",
                [(s.id, s.document_id, s.path, s.text, s.url) for s in sections],
            )
            cur.executemany(
                """
                INSERT INTO chunks (id, document_id, section_id, ord, parts, embed_text, substances, audience,
                                    embedding, embedding_model)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s::vector, %s)
                """,
                [
                    (
                        c.id,
                        c.document_id,
                        c.section_id,
                        i,
                        Jsonb([p.as_json() for p in c.parts]),
                        c.embed_text,
                        c.substances,
                        c.audience,
                        _vector(v),
                        model,
                    )
                    for i, (c, v) in enumerate(zip(chunks, vectors))
                ],
            )
