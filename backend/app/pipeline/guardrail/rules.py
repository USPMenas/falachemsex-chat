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


class UrgencyRules:
    def __init__(self, data: dict):
        self.medical = [re.compile(p) for p in data.get("medical") or []]
        self.emotional = [re.compile(p) for p in data.get("emotional") or []]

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
