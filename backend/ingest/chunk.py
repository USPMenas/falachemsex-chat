"""Chunk: the heading tree -> sections (parent units) and chunks (search units).

- A section is an entry (a substance, a practice, an interaction pair…) or a chapter's intro text.
- In "labels" mode (the default) each label subsection is a unit. Units over CHUNK_MAX are split
  at block boundaries (the heading repeats in every piece); tiny neighbours are merged within the
  same entry while the result stays under CHUNK_MAX.
- In "whole" mode (interaction pairs) the entry is one chunk and each label is one of its `parts`,
  so the context builder can drop clinical parts for the `user` profile.

Chunk ids are stable path slugs: `<doc>/<entry>/<label>`, so evals and logs keep pointing at
the same chunk across reruns.
"""

from __future__ import annotations

import math
import re
import unicodedata
from dataclasses import dataclass, field
from types import ModuleType

from ingest.structure import Node, blocks_md

CHUNK_MIN = 300
CHUNK_MAX = 1500
SLUG_MAX = 60


@dataclass
class Part:
    kind: str
    heading: str | None
    text: str

    def as_json(self) -> dict:
        return {"kind": self.kind, "heading": self.heading, "text": self.text}


@dataclass
class Section:
    id: str
    document_id: str
    path: list[str]  # [document title, chapter, entry]
    text: str  # the whole entry as Markdown (labels as "### " headings)
    url: str | None = None  # where to read it (the site's page); documents without one have None


@dataclass
class Chunk:
    id: str
    document_id: str
    section_id: str
    path: list[str]  # section path + this chunk's heading(s)
    parts: list[Part]
    substances: list[str] = field(default_factory=list)
    audience: str = "all"
    embed_text: str = ""

    @property
    def text(self) -> str:
        return "\n\n".join(p.text for p in self.parts)


def slugify(text: str, max_len: int = SLUG_MAX) -> str:
    text = unicodedata.normalize("NFKD", text.casefold())
    text = "".join(c for c in text if not unicodedata.combining(c))
    words = re.findall(r"[a-z0-9]+", text)
    out = ""
    for w in words:
        if len(out) + len(w) + 1 > max_len and out:
            break
        out = f"{out}-{w}" if out else w
    return out or "x"


def short_title(title: str) -> str:
    """The part of a title that names it: no parentheses, and only the first of "A / B" or "A | B".

    "GHB (Ácido gama-hidroxibutírico) / GBL (…)" -> "GHB"; "Poppers (nitritos) + Viagra (…)" ->
    "Poppers + Viagra"; "Footing (…) e Fisting (…)" -> "Footing e Fisting".
    """
    t = re.sub(r"\s*\([^)]*\)", "", title)
    if "+" not in t:
        t = re.split(r"\s+[/|]\s*|\s*[/|]\s+", t)[0]
    return t.strip()


@dataclass
class _Unit:
    heading: str | None
    blocks: list[tuple[str, str]]
    slug: str
    split: bool = False  # a piece of a split label: never merged

    @property
    def size(self) -> int:
        return len(blocks_md(self.blocks))


def _split(unit: _Unit) -> list[_Unit]:
    """Balanced split at block boundaries: the fewest pieces that each fit in CHUNK_MAX
    (a single block longer than that stays whole)."""
    if unit.size <= CHUNK_MAX or len(unit.blocks) < 2:
        return [unit]
    sizes = [len(md) + 2 for _, md in unit.blocks]
    total = sum(sizes)
    pieces: list[list[tuple[str, str]]] = []
    for n in range(math.ceil(unit.size / CHUNK_MAX), len(unit.blocks) + 1):
        target = total / n
        pieces = [[] for _ in range(n)]
        cum = 0
        for block, size in zip(unit.blocks, sizes):
            pieces[min(n - 1, int((cum + size / 2) / target))].append(block)
            cum += size
        pieces = [p for p in pieces if p]
        if all(len(blocks_md(p)) <= CHUNK_MAX or len(p) == 1 for p in pieces):
            break
    if len(pieces) == 1:
        return [unit]
    return [_Unit(unit.heading, blocks, f"{unit.slug}-{i}", split=True) for i, blocks in enumerate(pieces, 1)]


def _merge(units: list[_Unit]) -> list[list[_Unit]]:
    groups: list[list[_Unit]] = []
    for u in units:
        # Two pieces of the same split label stay apart (that's why it was split).
        same_label = u.split and groups and groups[-1][-1].split and groups[-1][-1].heading == u.heading
        if groups and not same_label:
            cur = sum(x.size for x in groups[-1])
            if (cur < CHUNK_MIN or u.size < CHUNK_MIN) and cur + u.size <= CHUNK_MAX:
                groups[-1].append(u)
                continue
        groups.append([u])
    return groups


class ChunkError(Exception):
    pass


def chunk_document(doc_id: str, doc_title: str, root: Node, rules: ModuleType, audience: str = "all"):
    """Returns (sections, chunks)."""
    chunk_mode = getattr(rules, "chunk_mode", lambda chapter: "labels")
    part_kind = getattr(rules, "part_kind", lambda heading: slugify(heading, 40) if heading else "intro")
    # Optional display label for a merged group ("Identificação · Efeitos esperados"); the chunk
    # id uses its first segment.
    group_name = getattr(rules, "group_name", lambda chapter, headings: None)

    sections: list[Section] = []
    chunks: list[Chunk] = []
    used_ids: set[str] = set()

    def unique(base: str) -> str:
        if base not in used_ids:
            used_ids.add(base)
            return base
        i = 2
        while f"{base}-{i}" in used_ids:
            i += 1
        used_ids.add(f"{base}-{i}")
        return f"{base}-{i}"

    section_slug = getattr(rules, "section_slug", lambda chapter, title: None)

    def add_section(chapter: Node, title: str, units: list[_Unit], md: str, mode: str) -> None:
        sid = unique(f"{doc_id}/{section_slug(chapter.title, title) or slugify(short_title(title))}")
        path = [doc_title] + ([chapter.title] if chapter.title != title else []) + [title]
        sections.append(Section(id=sid, document_id=doc_id, path=path, text=md))
        units = [u for u in units if u.blocks]
        if not units:
            return

        if mode == "whole":
            parts = [Part(part_kind(u.heading), u.heading, blocks_md(u.blocks)) for u in units]
            chunks.append(Chunk(id=sid, document_id=doc_id, section_id=sid, path=path, parts=parts, audience=audience))
            return

        pieces = [p for u in units for p in _split(u)]
        for group in _merge(pieces):
            headings = [u.heading for u in group if u.heading]
            name = group_name(chapter.title, headings) if len(group) > 1 else None
            if name:
                slug = slugify(name.split(" · ")[0])
            else:  # the first unit with a heading names the chunk (an intro rides along)
                slug = next((u.slug for u in group if u.heading), group[0].slug)
            cid = unique(f"{sid}/{slug}")
            parts = [Part(part_kind(u.heading), u.heading, blocks_md(u.blocks)) for u in group]
            label = name or " · ".join(dict.fromkeys(headings))
            chunks.append(
                Chunk(
                    id=cid,
                    document_id=doc_id,
                    section_id=sid,
                    path=path + ([label] if label else []),
                    parts=parts,
                    audience=audience,
                )
            )

    for chapter in root.children:
        mode = chunk_mode(chapter.title)
        if chapter.blocks:
            unit = _Unit(None, chapter.blocks, "intro")
            add_section(chapter, chapter.title, [unit], blocks_md(chapter.blocks), "labels")
        for entry in chapter.children:
            units = []
            if entry.blocks:
                units.append(_Unit(None, entry.blocks, "intro"))
            for label in entry.children:
                units.append(_Unit(label.title, label.blocks, slugify(label.title)))
                if label.children:
                    raise ChunkError(f"unexpected heading below a label: {label.title}")
            md = blocks_md(entry.blocks) if entry.blocks else ""
            for label in entry.children:
                md += f"\n\n### {label.title}\n\n{blocks_md(label.blocks)}"
            add_section(chapter, entry.title, units, md.strip(), mode)

    if root.blocks:
        raise ChunkError("text before the first chapter: add a chapter rule")
    return sections, chunks
