"""The 35 s backend deadline and the per-stage budgets carved out of it."""

from __future__ import annotations

import time
from typing import Callable

# Kept back from every stage so the response (fallback included) still goes out in time.
RESERVE_S = 0.5


class Deadline:
    def __init__(self, total_s: float, clock: Callable[[], float] = time.monotonic):
        self._clock = clock
        self._start = clock()
        self.total_s = total_s

    def elapsed(self) -> float:
        return self._clock() - self._start

    def remaining(self) -> float:
        return max(0.0, self.total_s - self.elapsed())

    def budget(self, stage_s: float) -> float:
        """Time a stage may take: its own budget, capped by what is left minus the reserve."""
        return max(0.0, min(stage_s, self.remaining() - RESERVE_S))
