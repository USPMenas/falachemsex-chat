"""Retrieval eval: runs tests/evals/retrieval.yaml against the database and prints hit@k / MRR.

    uv run python tests/evals/run_evals.py                  # hybrid search, by tag
    uv run python tests/evals/run_evals.py --compare        # + vector-only and each signal removed
    uv run python tests/evals/run_evals.py --q "G com bala" # one question: hits, signals, context

Needs Postgres with the chunks loaded and OPENAI_API_KEY (question embeddings are cached in
knowledge/eval-embeddings-cache.jsonl, so a rerun makes no API calls unless questions change).

A question counts as a hit@k if any expected chunk is among the top k hits; "ctx" counts it if an
expected chunk made it into the context the model would read.
"""

from __future__ import annotations

import argparse
import asyncio
import statistics
import sys
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

import yaml

BACKEND = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BACKEND))

from app.pipeline.retrieval.retrieve import MIN_SIMILARITY, Retrieval, retrieve  # noqa: E402
from app.pipeline.retrieval.search import WEIGHTS  # noqa: E402
from app.settings import get_settings  # noqa: E402

EVAL_FILE = Path(__file__).with_name("retrieval.yaml")
CACHE_FILE = BACKEND / "knowledge" / "eval-embeddings-cache.jsonl"

VARIANTS = {
    "hybrid": WEIGHTS,
    "vector only": {"vector": 1.0},
    "no text": {**WEIGHTS, "text": 0.0},
    "no substance": {**WEIGHTS, "substance": 0.0},
}


@dataclass
class Result:
    q: dict
    rank: int | None  # 1-based rank of the first expected chunk
    in_context: bool
    retrieval: Retrieval


def context_ids(r: Retrieval) -> set[str]:
    return {c.id for s in r.context for c in s.chunks}


async def run(questions: list[dict], vectors: list[list[float]], weights: dict, conn, llm, settings) -> list[Result]:
    out = []
    for q, vec in zip(questions, vectors):
        r = await retrieve(q["q"], q.get("profile", "user"), conn=conn, llm=llm, settings=settings, vector=vec, weights=weights)
        ids = [h.id for h in r.hits]
        rank = next((i for i, x in enumerate(ids, 1) if x in q["expected"]), None)
        out.append(Result(q, rank, bool(set(q["expected"]) & context_ids(r)), r))
    return out


def metrics(results: list[Result]) -> dict[str, dict[str, float]]:
    by_tag: dict[str, list[Result]] = defaultdict(list)
    for r in results:
        if r.q["expected"]:
            for t in ["ALL", *r.q.get("tags", [])]:
                by_tag[t].append(r)
    table = {}
    for tag, rs in by_tag.items():
        n = len(rs)
        hit = lambda k: sum(1 for r in rs if r.rank and r.rank <= k) / n  # noqa: E731
        table[tag] = {
            "n": n,
            "hit@1": hit(1),
            "hit@3": hit(3),
            "hit@5": hit(5),
            "MRR": sum(1 / r.rank for r in rs if r.rank) / n,
            "ctx": sum(r.in_context for r in rs) / n,
        }
    return table


def print_table(table: dict) -> None:
    cols = ["hit@1", "hit@3", "hit@5", "MRR", "ctx"]
    print(f"{'tag':14} {'n':>3} " + " ".join(f"{c:>6}" for c in cols))
    for tag in sorted(table, key=lambda t: (t != "ALL", t)):
        row = table[tag]
        print(f"{tag:14} {row['n']:3} " + " ".join(f"{row[c]:6.2f}" for c in cols))


def print_details(results: list[Result]) -> None:
    misses = [r for r in results if r.q["expected"] and (r.rank is None or r.rank > 5 or not r.in_context)]
    print("\nMisses (expected chunk not in the top 5, or not in the context):")
    for r in misses or []:
        top = ", ".join(h.id for h in r.retrieval.hits[:3])
        print(f"  rank {r.rank or '-':>2} ctx {'y' if r.in_context else 'n'} | {r.q['q']}\n      top: {top}")
    if not misses:
        print("  none")

    answerable = [r for r in results if r.q["expected"]]
    sims = [r.retrieval.best_similarity for r in answerable]
    print(f"\nBest similarity (\"no hits\" when under {MIN_SIMILARITY} and no substance is named):")
    print(
        f"  answerable: min {min(sims):.3f}, median {statistics.median(sims):.3f}; "
        f"{sum(r.retrieval.weak for r in answerable)} would get the \"no hits\" reply"
    )
    for r in results:
        if not r.q["expected"]:
            kind = "off topic" if "off-topic" in r.q.get("tags", []) else "no answer"
            flag = "no hits" if r.retrieval.weak else "answered from context"
            print(f"  {kind:10}  {r.retrieval.best_similarity:.3f} {flag} | {r.q['q']}")


def threshold_problems(results: list[Result]) -> list[str]:
    """Off-topic questions must get "no hits"; answerable ones must not."""
    out = []
    for r in results:
        off_topic = "off-topic" in r.q.get("tags", [])
        if off_topic and not r.retrieval.weak:
            out.append(f"off-topic question not flagged: {r.q['q']}")
        if r.q["expected"] and r.retrieval.weak:
            out.append(f"answerable question flagged as no hits: {r.q['q']}")
    return out


def print_one(r: Retrieval) -> None:
    qs = r.substances
    print(f"substances: strong {qs.strong or '-'}, slang {qs.weak or '-'}")
    print(f"best similarity {r.best_similarity:.3f}{' (weak: no hits reply)' if r.weak else ''}\n")
    print(f"{'#':>2} {'score':>7} {'sim':>5} {'vec':>4} {'text':>4} {'subs':>4}  chunk")
    for i, h in enumerate(r.hits[:10], 1):
        rk = lambda name: str(h.ranks.get(name, "-"))  # noqa: E731
        print(f"{i:2} {h.score:7.4f} {h.similarity:5.3f} {rk('vector'):>4} {rk('text'):>4} {rk('substance'):>4}  {h.id}")
    print("\nContext:")
    for s in r.context:
        mark = " (whole section)" if s.expanded else ""
        print(f"  {s.chars:6} chars  {s.id}{mark}: {', '.join(c.id.rsplit('/', 1)[-1] for c in s.chunks)}")


async def embed_questions(texts: list[str], llm, settings) -> list[list[float]]:
    from ingest.embed import EmbeddingCache, embed_texts

    cache = EmbeddingCache(CACHE_FILE)
    vectors, _ = await embed_texts(
        texts, llm, cache, model=settings.embedding_model, dimensions=settings.embedding_dimensions
    )
    return vectors


async def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--compare", action="store_true", help="also run vector-only and each signal removed")
    ap.add_argument("--q", help="run one question and show its hits and context")
    ap.add_argument("--profile", default="user", choices=["user", "health-professional"], help="profile for --q")
    ap.add_argument("--tag", help="only questions with this tag")
    args = ap.parse_args(argv)

    import psycopg

    from app.llm.litellm_client import LiteLLMClient

    settings = get_settings()
    key = settings.openai_api_key.get_secret_value() if settings.openai_api_key else None
    llm = LiteLLMClient(api_key=key)

    async with await psycopg.AsyncConnection.connect(settings.database_url, connect_timeout=5) as conn:
        if args.q:
            [vec] = await embed_questions([args.q], llm, settings)
            print_one(await retrieve(args.q, args.profile, conn=conn, llm=llm, settings=settings, vector=vec))
            return 0

        questions = yaml.safe_load(EVAL_FILE.read_text(encoding="utf-8"))["questions"]
        if args.tag:
            questions = [q for q in questions if args.tag in q.get("tags", [])]
        vectors = await embed_questions([q["q"] for q in questions], llm, settings)

        variants = VARIANTS if args.compare else {"hybrid": WEIGHTS}
        results = {}
        for name, weights in variants.items():
            results[name] = await run(questions, vectors, weights, conn, llm, settings)

    if args.compare:
        print(f"{'variant':14} " + " ".join(f"{c:>6}" for c in ["hit@1", "hit@3", "hit@5", "MRR", "ctx"]))
        for name, rs in results.items():
            row = metrics(rs)["ALL"]
            print(f"{name:14} " + " ".join(f"{row[c]:6.2f}" for c in ["hit@1", "hit@3", "hit@5", "MRR", "ctx"]))
        print()
    print_table(metrics(results["hybrid"]))
    print_details(results["hybrid"])
    problems = threshold_problems(results["hybrid"])
    for p in problems:
        print(f"\n✗ {p}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
