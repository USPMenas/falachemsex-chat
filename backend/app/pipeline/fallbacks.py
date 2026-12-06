"""Pre-written replies from config/fixed_replies.yaml: guardrail routes, "no hits" and fallbacks.

One file per language: fixed_replies.yaml (pt-BR) and fixed_replies.<lang>.yaml for the others.
Every language must have the same keys and safety levels, checked when loading: a missing
translation fails at startup, never in the middle of an urgent conversation.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import yaml

from app.language import DEFAULT_LANGUAGE, LANGUAGES
from app.pipeline.safety import SafetyLevel

CONFIG = Path(__file__).resolve().parents[2] / "config"
DEFAULT_PATH = CONFIG / "fixed_replies.yaml"


def path_for(language: str) -> Path:
    return DEFAULT_PATH if language == DEFAULT_LANGUAGE else CONFIG / f"fixed_replies.{language}.yaml"


@dataclass(frozen=True)
class FixedReply:
    key: str
    content: str
    safety_level: SafetyLevel


def _shape(data: dict) -> dict:
    """Each key and its safety level (None for the plain-text alerts)."""
    return {k: (v.get("safety_level") if isinstance(v, dict) else None) for k, v in data.items()}


class FixedReplies:
    def __init__(self, data: dict, translations: dict[str, dict] | None = None):
        """`data` is the pt-BR file; `translations` the other languages' files, by language."""
        self.by_language = {DEFAULT_LANGUAGE: data, **(translations or {})}
        expected = _shape(data)
        for lang, other in self.by_language.items():
            if _shape(other) != expected:
                raise ValueError(f"fixed replies for {lang} don't match the pt-BR keys and safety levels")

    @property
    def data(self) -> dict:
        return self.by_language[DEFAULT_LANGUAGE]

    @classmethod
    def load(cls, path: Path = DEFAULT_PATH) -> FixedReplies:
        def read(p: Path) -> dict:
            return yaml.safe_load(p.read_text(encoding="utf-8"))

        translations = {lang: read(path_for(lang)) for lang in LANGUAGES if lang != DEFAULT_LANGUAGE}
        return cls(read(path), translations)

    def _data(self, language: str) -> dict:
        return self.by_language[language]  # KeyError = unsupported language (the API validates it)

    def get(self, key: str, language: str = DEFAULT_LANGUAGE) -> FixedReply:
        item = self._data(language)[key]
        return FixedReply(key, item["content"].strip(), item["safety_level"])

    def alert(self, kind: str, language: str = DEFAULT_LANGUAGE) -> str:
        """The standard alert block for an urgency kind ("medical" | "emotional")."""
        return self._data(language)[f"alert_urgent_{kind}"].strip()

    def fallback_for(
        self, urgent: tuple[str, ...], language: str = DEFAULT_LANGUAGE, *, distress: bool = False
    ) -> FixedReply:
        """Situation-specific fallback: urgent messages always get emergency guidance; emotional
        distress without immediate risk gets its own message."""
        if "medical" in urgent:
            return self.get("fallback_urgent_medical", language)
        if "emotional" in urgent:
            return self.get("fallback_urgent_emotional", language)
        if distress:
            return self.get("fallback_emotional_distress", language)
        return self.get("fallback", language)


@lru_cache
def default_replies() -> FixedReplies:
    return FixedReplies.load()
