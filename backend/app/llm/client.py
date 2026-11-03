"""The one interface the backend uses for model calls, so tests run offline (FakeLLMClient)
and each pipeline stage can switch model through config."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol


class LLMError(Exception):
    """Any provider failure (network, auth, rate limit, timeout, bad or non-JSON response)."""


@dataclass(frozen=True)
class ModelSpec:
    """Which model a stage uses and how. `reasoning_effort` only applies to reasoning models
    (gpt-5.x); `temperature` only to the others."""

    model: str
    reasoning_effort: str | None = None
    temperature: float | None = None
    max_output_tokens: int | None = None


@dataclass
class LLMResult:
    data: dict  # the parsed JSON object (already validated against the schema by the provider)
    model: str
    input_tokens: int = 0
    output_tokens: int = 0
    extra: dict = field(default_factory=dict)


class LLMClient(Protocol):
    async def embed(self, texts: list[str], *, model: str, dimensions: int | None = None) -> list[list[float]]:
        """One vector per text, in input order."""
        ...

    async def complete_json(
        self,
        messages: list[dict],
        *,
        spec: ModelSpec,
        schema: dict,
        name: str,
        timeout_s: float,
    ) -> LLMResult:
        """One chat completion with strict JSON-schema output. `name` identifies the stage
        (classifier, generation, judge): it is the schema name and what FakeLLMClient scripts by.
        Raises LLMError on any failure, including a timeout."""
        ...
