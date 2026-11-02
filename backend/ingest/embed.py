"""Embed: batched embedding calls, cached by hash(model, dimensions, embed_text).

The cache is a local file (knowledge/embeddings-cache.jsonl, gitignored with knowledge/), so a
rerun, or a rebuild of the database, only pays for text that changed.
"""

from __future__ import annotations

import array
import base64
import hashlib
import json
from pathlib import Path

from app.llm.client import LLMClient

BATCH_SIZE = 64


def cache_key(model: str, dimensions: int | None, text: str) -> str:
    return hashlib.sha256(f"{model}\x00{dimensions or ''}\x00{text}".encode()).hexdigest()


def _pack(vec: list[float]) -> str:
    return base64.b64encode(array.array("f", vec).tobytes()).decode()


def _unpack(data: str) -> list[float]:
    a = array.array("f")
    a.frombytes(base64.b64decode(data))
    return a.tolist()


class EmbeddingCache:
    def __init__(self, path: Path):
        self.path = path
        self._mem: dict[str, list[float]] = {}
        if path.exists():
            for line in path.read_text(encoding="utf-8").splitlines():
                if line.strip():
                    row = json.loads(line)
                    self._mem[row["key"]] = _unpack(row["vector"])

    def get(self, key: str) -> list[float] | None:
        return self._mem.get(key)

    def put_many(self, items: dict[str, list[float]], model: str) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("a", encoding="utf-8") as f:
            for key, vec in items.items():
                self._mem[key] = vec
                f.write(json.dumps({"key": key, "model": model, "vector": _pack(vec)}) + "\n")


async def embed_texts(
    texts: list[str],
    client: LLMClient,
    cache: EmbeddingCache,
    *,
    model: str,
    dimensions: int | None = None,
) -> tuple[list[list[float]], int]:
    """Vectors for `texts` (input order) and how many were newly embedded."""
    keys = [cache_key(model, dimensions, t) for t in texts]
    todo = list(dict.fromkeys(k for k in keys if cache.get(k) is None))
    text_by_key = dict(zip(keys, texts))
    for i in range(0, len(todo), BATCH_SIZE):
        batch = todo[i : i + BATCH_SIZE]
        vectors = await client.embed([text_by_key[k] for k in batch], model=model, dimensions=dimensions)
        cache.put_many(dict(zip(batch, vectors)), model)
    return [cache.get(k) for k in keys], len(todo)
