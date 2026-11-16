"""Layer 1: deterministic urgency rules (config/urgency_patterns.yaml). Under 1 ms.

Rules can only raise urgency. They never block a message and never decide off-topic.

One file per language (urgency_patterns.yaml for pt-BR, urgency_patterns.<lang>.yaml for the
others), and every language's rules run on every message, whatever language the person chose in
the interface: someone who picked English may still write in Portuguese, and the cost of a false
positive is only showing the emergency contacts.
"""

from __future__ import annotations

import re
import unicodedata
from functools import lru_cache
from pathlib import Path
from typing import Literal

import yaml

from app.language import DEFAULT_LANGUAGE, LANGUAGES

Urgency = Literal["none", "medical", "emotional"]

CONFIG = Path(__file__).resolve().parents[3] / "config"
DEFAULT_PATH = CONFIG / "urgency_patterns.yaml"


def path_for(language: str) -> Path:
    return DEFAULT_PATH if language == DEFAULT_LANGUAGE else CONFIG / f"urgency_patterns.{language}.yaml"


def normalize(text: str) -> str:
    """Same as the frontend's normalizeText: lowercase and no accents (punctuation kept)."""
    text = unicodedata.normalize("NFD", text.lower())
    return "".join(c for c in text if not unicodedata.combining(c))


def _entries(items: list | None, language: str) -> list[tuple[re.Pattern, str, str]]:
    """Each rule is {pattern, example}; a bare string (pattern only) is accepted too."""
    out = []
    for item in items or []:
        if isinstance(item, str):
            out.append((re.compile(item), "", language))
        else:
            out.append((re.compile(item["pattern"]), str(item.get("example", "")), language))
    return out


class UrgencyRules:
    def __init__(self, data: dict, translations: dict[str, dict] | None = None):
        """`data` is the pt-BR file; `translations` the other languages' files, by language."""
        sources = {DEFAULT_LANGUAGE: data, **(translations or {})}
        self._rules = {
            kind: [rule for lang, d in sources.items() for rule in _entries(d.get(kind), lang)]
            for kind in ("medical", "emotional")
        }
        self.medical = [p for p, _, _ in self._rules["medical"]]
        self.emotional = [p for p, _, _ in self._rules["emotional"]]

    def catalog(self) -> list[dict]:
        """Every rule with its plain-words example, for the dev trace (presentation mode)."""
        return [
            {"urgency": kind, "pattern": p.pattern, "example": example, "language": lang}
            for kind, rules in self._rules.items()
            for p, example, lang in rules
        ]

    @classmethod
    def load(cls, path: Path = DEFAULT_PATH) -> UrgencyRules:
        def read(p: Path) -> dict:
            return yaml.safe_load(p.read_text(encoding="utf-8"))

        translations = {lang: read(path_for(lang)) for lang in LANGUAGES if lang != DEFAULT_LANGUAGE}
        return cls(read(path), translations)

    def detect(self, message: str) -> Urgency:
        return self.match(message)[0]

    def match(self, message: str) -> tuple[Urgency, str | None]:
        """The urgency and the first pattern that matched (for the dev trace)."""
        text = normalize(message)
        for kind, patterns in (("medical", self.medical), ("emotional", self.emotional)):
            for p in patterns:
                if p.search(text):
                    return kind, p.pattern  # type: ignore[return-value]
        return "none", None


@lru_cache
def default_rules() -> UrgencyRules:
    return UrgencyRules.load()
