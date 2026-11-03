"""Deterministic offline LLMClient for tests.

`complete_json` answers from a script per stage name: a list consumed in order (the last item
repeats) whose items are a dict (returned as is), an Exception (raised) or a callable
`(messages) -> dict | Exception`. Every call is recorded in `calls`.
"""

from __future__ import annotations

import asyncio
import hashlib
import math
from typing import Any, Callable

from app.llm.client import LLMError, LLMResult, ModelSpec

Script = dict | Exception | Callable[[list[dict]], Any]


class FakeLLMClient:
    def __init__(self, dimensions: int = 8, scripts: dict[str, list[Script]] | None = None, delay_s: float = 0.0):
        self.dimensions = dimensions
        self.embed_calls: list[list[str]] = []
        self.scripts = {k: list(v) for k, v in (scripts or {}).items()}
        self.calls: list[tuple[str, list[dict]]] = []
        self.delay_s = delay_s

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

    def calls_for(self, name: str) -> list[list[dict]]:
        return [m for n, m in self.calls if n == name]

    async def complete_json(
        self, messages: list[dict], *, spec: ModelSpec, schema: dict, name: str, timeout_s: float
    ) -> LLMResult:
        self.calls.append((name, messages))
        script = self.scripts.get(name)
        if not script:
            raise LLMError(f"no script for {name}")
        item = script.pop(0) if len(script) > 1 else script[0]
        if self.delay_s:
            try:
                async with asyncio.timeout(timeout_s):
                    await asyncio.sleep(self.delay_s)
            except TimeoutError as exc:
                raise LLMError("TimeoutError") from exc
        if callable(item) and not isinstance(item, Exception):
            item = item(messages)
        if isinstance(item, Exception):
            raise item
        return LLMResult(data=item, model=f"fake/{spec.model}")
