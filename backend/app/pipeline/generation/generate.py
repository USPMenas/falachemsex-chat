"""Generation: one call with strict JSON output {content, safetyLevel, sourceIds, coverage}.

`sourceIds` is an enum of the excerpts actually sent (S1…Sn), so the provider can't return an
id that doesn't exist; the output check still validates it (the fake client in tests doesn't
enforce schemas, and neither would every provider).
"""

from __future__ import annotations

from dataclasses import dataclass, field

from app.language import DEFAULT_LANGUAGE
from app.llm.client import LLMClient, LLMError, ModelSpec
from app.pipeline.retrieval.context import ContextSection
from app.pipeline.generation.prompts import build_messages, source_ids

LEVELS = ["normal", "attention", "urgent"]
COVERAGE = ["full", "partial", "none"]


def schema(ids: list[str]) -> dict:
    return {
        "type": "object",
        "properties": {
            "content": {"type": "string"},
            "safetyLevel": {"type": "string", "enum": LEVELS},
            "sourceIds": {"type": "array", "items": {"type": "string", "enum": ids}},
            "coverage": {"type": "string", "enum": COVERAGE},
        },
        "required": ["content", "safetyLevel", "sourceIds", "coverage"],
        "additionalProperties": False,
    }


@dataclass
class Draft:
    content: str
    safety_level: str
    source_ids: list[str]
    coverage: str
    model: str = ""
    input_tokens: int = 0
    output_tokens: int = 0
    prompt: list[dict] = field(default_factory=list)  # the messages sent; dev trace only


def parse(data: dict) -> Draft:
    content = data.get("content")
    if not isinstance(content, str) or not content.strip():
        raise ValueError("empty content")
    level = data.get("safetyLevel")
    ids = data.get("sourceIds")
    coverage = data.get("coverage")
    return Draft(
        content=content.strip(),
        # An unknown level becomes "attention": never lower than the model meant.
        safety_level=level if level in LEVELS else "attention",
        source_ids=[s for s in ids if isinstance(s, str)] if isinstance(ids, list) else [],
        coverage=coverage if coverage in COVERAGE else "full",
    )


async def generate(
    *,
    llm: LLMClient,
    spec: ModelSpec,
    timeout_s: float,
    profile: str,
    message: str,
    search_query: str,
    history: list[dict],
    context: list[ContextSection],
    urgent: tuple[str, ...],
    attention: bool,
    feedback: list[str] | None = None,
    language: str = DEFAULT_LANGUAGE,
) -> Draft:
    """Raises LLMError on provider failure, timeout or unusable output."""
    messages = build_messages(
        profile=profile,
        message=message,
        search_query=search_query,
        history=history,
        context=context,
        urgent=urgent,
        attention=attention,
        feedback=feedback,
        language=language,
    )
    result = await llm.complete_json(
        messages, spec=spec, schema=schema(source_ids(context)), name="generation", timeout_s=timeout_s
    )
    try:
        draft = parse(result.data)
    except ValueError as exc:
        raise LLMError("invalid_generation") from exc
    draft.model, draft.input_tokens, draft.output_tokens = result.model, result.input_tokens, result.output_tokens
    draft.prompt = messages
    return draft
