"""Substance detection with the dictionary in config/synonyms.yaml.

Used by ingestion (tagging `chunks.substances`) and by retrieval (on the question).
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import yaml

DEFAULT_PATH = Path(__file__).resolve().parents[3] / "config" / "synonyms.yaml"


def fold(text: str) -> str:
    """Lowercase, no accents, punctuation (hyphens, slashes…) as single spaces."""
    text = unicodedata.normalize("NFKD", text.casefold())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return " ".join(re.findall(r"[a-z0-9]+", text))


def _pattern(terms: list[str]) -> re.Pattern | None:
    folded = sorted({fold(str(t)) for t in terms if fold(str(t))}, key=len, reverse=True)
    if not folded:
        return None
    alts = "|".join(re.escape(t) for t in folded)
    return re.compile(rf"(?<![a-z0-9])(?:{alts})s?(?![a-z0-9])")


@dataclass(frozen=True)
class Substance:
    id: str
    name: str
    terms: re.Pattern | None
    ambiguous: re.Pattern | None


class SubstanceDictionary:
    def __init__(self, data: dict):
        self.substances = [
            Substance(
                id=sid,
                name=s["name"],
                terms=_pattern(s.get("terms") or []),
                ambiguous=_pattern(s.get("ambiguous") or []),
            )
            for sid, s in data["substances"].items()
        ]

    @classmethod
    def load(cls, path: Path = DEFAULT_PATH) -> SubstanceDictionary:
        return cls(yaml.safe_load(path.read_text(encoding="utf-8")))

    def find(self, text: str, *, include_ambiguous: bool = False) -> list[str]:
        """Substance ids mentioned in `text`, in dictionary order."""
        folded = fold(text)
        found = []
        for s in self.substances:
            if s.terms and s.terms.search(folded):
                found.append(s.id)
            elif include_ambiguous and s.ambiguous and s.ambiguous.search(folded):
                found.append(s.id)
        return found

    def name(self, sid: str) -> str:
        return next(s.name for s in self.substances if s.id == sid)


@lru_cache
def default_dictionary() -> SubstanceDictionary:
    return SubstanceDictionary.load()
