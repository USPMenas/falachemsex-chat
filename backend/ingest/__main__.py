"""python -m ingest: context/*.docx|*.pdf -> knowledge/*.md (+ report.md) -> chunks in Postgres.

Steps: Register, Convert, Structure, Verify, Chunk, Enrich, then (without --dry-run) Embed, Load.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import importlib
import json
import sys
from dataclasses import dataclass
from pathlib import Path

import yaml

from app.pipeline.retrieval.substances import SubstanceDictionary
from app.settings import get_settings
from ingest.chunk import Chunk, Section, chunk_document
from ingest.convert import convert, source_text
from ingest.convert_pdf import convert_pdf, source_text as pdf_source_text
from ingest.enrich import enrich
from ingest.report import DocReport, render
from ingest.structure import Override, render_markdown, structure
from ingest.verify import verify

HERE = Path(__file__).parent
BACKEND = HERE.parent


def load_documents(only: str | None) -> list[dict]:
    docs = yaml.safe_load((HERE / "documents.yaml").read_text(encoding="utf-8"))["documents"]
    if only:
        docs = [d for d in docs if d["id"] == only]
        if not docs:
            sys.exit(f"unknown document id: {only}")
    return docs


def load_overrides(doc_id: str) -> list[Override]:
    data = yaml.safe_load((HERE / "overrides.yaml").read_text(encoding="utf-8")) or {}
    return [Override(**o) for o in data.get(doc_id) or []]


@dataclass
class Prepared:
    doc: dict
    sections: list[Section]
    chunks: list[Chunk]
    report: DocReport


def prepare(doc: dict, source_dir: Path, out_dir: Path, dictionary: SubstanceDictionary) -> Prepared:
    path = source_dir / doc["file"]
    if not path.exists():
        sys.exit(f"{doc['id']}: missing {path}")
    rules = importlib.import_module(f"ingest.rules.{doc['rules']}")
    source_sha = hashlib.sha256(path.read_bytes()).hexdigest()
    is_pdf = path.suffix.lower() == ".pdf"
    doc = {**doc, "version": ("pdf" if is_pdf else "docx") + "-sha256:" + source_sha[:16]}

    # Convert, Structure
    lines = convert_pdf(path, rules) if is_pdf else convert(path)
    structured = structure(lines, rules, load_overrides(doc["id"]))
    frontmatter = {
        "id": doc["id"],
        "title": doc["title"],
        "source": doc["source"],
        "year": doc.get("year"),
        "reviewed_at": doc.get("reviewed_at"),
        "audience": doc.get("audience", "all"),
        "source_file": doc["file"],
        "source_sha256": source_sha,
    }
    markdown = render_markdown(structured.root, frontmatter)
    (out_dir / f"{doc['id']}.md").write_text(markdown, encoding="utf-8")

    # Verify
    reference = pdf_source_text(path, rules) if is_pdf else source_text(path)
    result = verify(reference, markdown, structured.removals, structured.moved)

    # Chunk, Enrich
    sections, chunks = chunk_document(doc["id"], doc["title"], structured.root, rules, doc.get("audience", "all"))
    enrich(sections, chunks, dictionary)
    with (out_dir / f"{doc['id']}.chunks.jsonl").open("w", encoding="utf-8") as f:
        for c in chunks:
            row = {
                "id": c.id,
                "section_id": c.section_id,
                "substances": c.substances,
                "audience": c.audience,
                "chars": len(c.text),
                "parts": [p.as_json() for p in c.parts],
                "embed_text": c.embed_text,
            }
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    report = DocReport(
        doc["id"], doc["title"], doc["file"], structured, result, rules,
        sections=sections, chunks=chunks, dictionary=dictionary,
    )
    return Prepared(doc, sections, chunks, report)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m ingest", description=__doc__.splitlines()[0])
    ap.add_argument("--dry-run", action="store_true", help="stop before Embed: no API calls, no database")
    ap.add_argument("--only", metavar="DOC_ID", help="process one document from documents.yaml")
    ap.add_argument("--force", action="store_true", help="reload documents even if their content_hash is unchanged")
    ap.add_argument("--source", type=Path, default=BACKEND.parent / "context", help="folder with the source .docx/.pdf files")
    ap.add_argument("--out", type=Path, default=BACKEND / "knowledge", help="folder for the Markdown and report")
    args = ap.parse_args(argv)

    args.out.mkdir(parents=True, exist_ok=True)
    dictionary = SubstanceDictionary.load()
    prepared = [prepare(doc, args.source, args.out, dictionary) for doc in load_documents(args.only)]

    report_name = "report.md" if not args.only else f"report-{args.only}.md"
    (args.out / report_name).write_text(render([p.report for p in prepared]), encoding="utf-8")

    failed = False
    for p in prepared:
        r = p.report
        ok = r.verify.ok and not r.structured.unmatched_overrides
        failed |= not ok
        print(
            f"{p.doc['id']}: verify {'ok' if ok else 'FAILED'} — {r.verify.source_words} source words, "
            f"{r.verify.removed_words} removed by rules, {len(r.verify.unexplained)} unexplained differences; "
            f"{len(p.sections)} sections, {len(p.chunks)} chunks"
        )
    print(f"report: {args.out / report_name}")

    if failed:
        print("Verify failed: nothing loaded. See the report.", file=sys.stderr)
        return 1
    if args.dry_run:
        return 0
    return asyncio.run(embed_and_load(prepared, args))


async def embed_and_load(prepared: list[Prepared], args) -> int:
    import psycopg

    from app.llm.litellm_client import LiteLLMClient
    from ingest.embed import EmbeddingCache, embed_texts
    from ingest.load import content_hash, load_document, stored_hash

    settings = get_settings()
    model, dims = settings.embedding_model, settings.embedding_dimensions
    key = settings.openai_api_key.get_secret_value() if settings.openai_api_key else None
    client = LiteLLMClient(api_key=key)
    cache = EmbeddingCache(args.out / "embeddings-cache.jsonl")

    with psycopg.connect(settings.database_url, connect_timeout=5) as conn:
        for p in prepared:
            doc_id = p.doc["id"]
            hash_ = content_hash(p.doc, p.sections, p.chunks, model, dims)
            if not args.force and stored_hash(conn, doc_id) == hash_:
                print(f"{doc_id}: unchanged, skipped")
                continue
            vectors, new = await embed_texts([c.embed_text for c in p.chunks], client, cache, model=model, dimensions=dims)
            load_document(conn, p.doc, p.sections, p.chunks, vectors, model=model, hash_=hash_)
            print(f"{doc_id}: loaded {len(p.sections)} sections, {len(p.chunks)} chunks ({new} newly embedded, model {model})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
