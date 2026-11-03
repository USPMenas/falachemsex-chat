"""Safety levels only go up through the pipeline."""

from __future__ import annotations

from typing import Literal

SafetyLevel = Literal["normal", "attention", "urgent"]

_ORDER = {"normal": 0, "attention": 1, "urgent": 2}


def raise_level(*levels: str | None) -> SafetyLevel:
    """The highest of the given levels (unknown or None count as normal)."""
    return max((lvl for lvl in levels if lvl in _ORDER), key=_ORDER.__getitem__, default="normal")  # type: ignore[return-value]
