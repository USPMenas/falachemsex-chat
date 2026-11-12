"""Layer 1: deterministic urgency rules (config/urgency_patterns.yaml). Under 1 ms.

Rules can only raise urgency. They never block a message and never decide off-topic.
"""

from __future__ import annotations

import re
import unicodedata
from functools import lru_cache
from pathlib import Path
from typing import Literal

import yaml

Urgency = Literal["none", "medical", "emotional"]

DEFAULT_PATH = Path(__file__).resolve().parents[3] / "config" / "urgency_patterns.yaml"


def normalize(text: str) -> str:
    """Same as the frontend's normalizeText: lowercase and no accents (punctuation kept)."""
    text = unicodedata.normalize("NFD", text.lower())
    return "".join(c for c in text if not unicodedata.combining(c))


def _entries(items: list | None) -> list[tuple[re.Pattern, str]]:
    """Each rule is {pattern, example}; a bare string (pattern only) is accepted too."""
    out = []
    for item in items or []:
        if isinstance(item, str):
            out.append((re.compile(item), ""))
        else:
            out.append((re.compile(item["pattern"]), str(item.get("example", ""))))
    return out


class UrgencyRules:
    def __init__(self, data: dict):
        self._rules = {"medical": _entries(data.get("medical")), "emotional": _entries(data.get("emotional"))}
        self.medical = [p for p, _ in self._rules["medical"]]
        self.emotional = [p for p, _ in self._rules["emotional"]]

    def catalog(self) -> list[dict]:
        """Every rule with its plain-words example, for the dev trace (presentation mode)."""
        return [
            {"urgency": kind, "pattern": p.pattern, "example": example}
            for kind, rules in self._rules.items()
            for p, example in rules
        ]

    @classmethod
    def load(cls, path: Path = DEFAULT_PATH) -> UrgencyRules:
        return cls(yaml.safe_load(path.read_text(encoding="utf-8")))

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
