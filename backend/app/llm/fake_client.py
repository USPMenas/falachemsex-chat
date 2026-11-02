"""Deterministic offline LLMClient for tests."""

from __future__ import annotations

import hashlib
import math


class FakeLLMClient:
    def __init__(self, dimensions: int = 8):
        self.dimensions = dimensions
        self.embed_calls: list[list[str]] = []

    async def embed(self, texts: list[str], *, model: str, dimensions: int | None = None) -> list[list[float]]:
        self.embed_calls.append(list(texts))
        dims = dimensions or self.dimensions
        out = []
        for t in texts:
            seed = hashlib.sha256(f"{model}|{t}".encode()).digest()
            v = [((seed[i % len(seed)] / 255.0) - 0.5) for i in range(dims)]
            norm = math.sqrt(sum(x * x for x in v)) or 1.0
            out.append([x / norm for x in v])
        return out
