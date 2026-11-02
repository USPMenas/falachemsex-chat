"""The one interface the backend uses for model calls, so tests run offline (FakeLLMClient)
and each pipeline stage can switch model through config."""

from __future__ import annotations

from typing import Protocol


class LLMError(Exception):
    """Any provider failure (network, auth, rate limit, bad response)."""


class LLMClient(Protocol):
    async def embed(self, texts: list[str], *, model: str, dimensions: int | None = None) -> list[list[float]]:
        """One vector per text, in input order."""
        ...
