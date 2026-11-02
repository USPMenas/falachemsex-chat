"""Verify: prove that no text was lost or invented between the .docx and the Markdown.

Compares the normalized word sequence of the source (every w:t in the document) with the
Markdown body. Words may only go missing where Structure recorded a removal (a drop rule, an
override, a heading rewrite); no word may appear that the source doesn't have.
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from difflib import SequenceMatcher

from ingest.normalize import tokens
from ingest.structure import Removal


@dataclass
class Hunk:
    op: str  # "missing" | "added"
    words: str
    context: str  # a few source words around it


@dataclass
class VerifyResult:
    source_words: int
    markdown_words: int
    removed_words: int
    unexplained: list[Hunk] = field(default_factory=list)
    # Recorded removals whose words were not actually missing (a rule claimed too much).
    overclaimed: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.unexplained and not self.overclaimed


def _strip_frontmatter(md: str) -> str:
    if md.startswith("---\n"):
        end = md.find("\n---\n", 4)
        if end != -1:
            return md[end + 5 :]
    return md


def verify(source: str, markdown: str, removals: list[Removal], moved: list[str] = ()) -> VerifyResult:
    src = tokens(source)
    out = tokens(_strip_frontmatter(markdown))

    missing: list[tuple[int, int]] = []
    added: list[tuple[int, int, int]] = []
    sm = SequenceMatcher(None, src, out, autojunk=False)
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op in ("delete", "replace"):
            missing.append((i1, i2))
        if op in ("insert", "replace"):
            added.append((i1, j1, j2))

    expected = Counter(t for r in removals for t in tokens(r.text))
    actually_missing = Counter(t for i1, i2 in missing for t in src[i1:i2])

    def ctx(i: int) -> str:
        return " ".join(src[max(0, i - 6) : i + 6])

    result = VerifyResult(
        source_words=len(src),
        markdown_words=len(out),
        removed_words=sum(expected.values()),
    )

    # Missing words not covered by a recorded removal.
    budget = expected.copy()
    for i1, i2 in missing:
        unexplained = []
        for t in src[i1:i2]:
            if budget[t] > 0:
                budget[t] -= 1
            else:
                unexplained.append(t)
        if unexplained:
            result.unexplained.append(Hunk("missing", " ".join(unexplained), ctx(i1)))

    # Added words must come from a moved line (which also counts as a removal at its source).
    add_budget = Counter(t for m in moved for t in tokens(m))
    for i1, j1, j2 in added:
        extra = []
        for t in out[j1:j2]:
            if add_budget[t] > 0:
                add_budget[t] -= 1
            else:
                extra.append(t)
        if extra:
            result.unexplained.append(Hunk("added", " ".join(extra), ctx(i1)))

    over = expected - actually_missing
    if over:
        result.overclaimed = sorted(over.elements())

    return result
