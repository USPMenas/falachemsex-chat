"""Pre-written replies from config/fixed_replies.yaml: guardrail routes, "no hits" and fallbacks."""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import yaml

from app.pipeline.safety import SafetyLevel

DEFAULT_PATH = Path(__file__).resolve().parents[2] / "config" / "fixed_replies.yaml"


@dataclass(frozen=True)
class FixedReply:
    key: str
    content: str
    safety_level: SafetyLevel


class FixedReplies:
    def __init__(self, data: dict):
        self.data = data

    @classmethod
    def load(cls, path: Path = DEFAULT_PATH) -> FixedReplies:
        return cls(yaml.safe_load(path.read_text(encoding="utf-8")))

    def get(self, key: str) -> FixedReply:
        item = self.data[key]
        return FixedReply(key, item["content"].strip(), item["safety_level"])

    def alert(self, kind: str) -> str:
        """The standard alert block for an urgency kind ("medical" | "emotional")."""
        return self.data[f"alert_urgent_{kind}"].strip()

    def fallback_for(self, urgent: tuple[str, ...]) -> FixedReply:
        """Situation-specific fallback: urgent messages always get emergency guidance."""
        if "medical" in urgent:
            return self.get("fallback_urgent_medical")
        if "emotional" in urgent:
            return self.get("fallback_urgent_emotional")
        return self.get("fallback")


@lru_cache
def default_replies() -> FixedReplies:
    return FixedReplies.load()
