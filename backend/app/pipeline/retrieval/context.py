"""Context: the top hits -> the sections the model reads.

- Hits are grouped by section (an Ebook entry, an interaction pair, a chapter intro), in the order
  of each section's best hit; inside a section, chunks keep their reading order.
- Parent expansion: when two or more hits fall in the same section, the whole section goes in
  (all its chunks), if it fits in SECTION_CAP. The model then sees the entry as written instead of
  scattered pieces.
- Profile filtering: the `user` profile never receives CLINICAL_PARTS (differential diagnoses,
  clinical management, the technical summary of each interaction pair). A chunk left with no
  parts is dropped.
- Sections are added while they fit in CONTEXT_BUDGET characters; the first always goes in.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

from psycopg import AsyncConnection

from app.pipeline.retrieval.search import Hit

# Part kinds only the health-professional profile receives (see ingest/rules/interacoes.py).
CLINICAL_PARTS = frozenset({"diagnosticos_diferenciais", "manejo_clinico", "resumo_tecnico"})

TOP_K = 6  # hits that select sections
SECTION_CAP = 6000  # chars: a section larger than this is not expanded
CONTEXT_BUDGET = 12000  # chars across all sections


@dataclass
class ContextChunk:
    id: str
    ord: int
    parts: list[dict]  # [{kind, heading, text}], already filtered for the profile

    @property
    def chars(self) -> int:
        return sum(len(p["text"]) for p in self.parts)

    def markdown(self) -> str:
        return "\n\n".join(f"### {p['heading']}\n\n{p['text']}" if p.get("heading") else p["text"] for p in self.parts)


@dataclass
class ContextSection:
    id: str
    document_id: str
    document_title: str
    source: str
    year: int | None
    reviewed_at: date | None
    path: list[str]  # [document title, chapter, entry]
    url: str | None = None  # the section's link (a site page), else the document's
    chunks: list[ContextChunk] = field(default_factory=list)
    expanded: bool = False
    hit_ids: list[str] = field(default_factory=list)  # the hits that selected it, best first

    @property
    def chars(self) -> int:
        return sum(c.chars for c in self.chunks)

    @property
    def title(self) -> str:
        return " › ".join(self.path[1:]) or self.document_title

    def markdown(self) -> str:
        return f"## {self.title}\n\n" + "\n\n".join(c.markdown() for c in self.chunks)


def visible_parts(parts: list[dict], profile: str) -> list[dict]:
    if profile == "health-professional":
        return list(parts)
    return [p for p in parts if p.get("kind") not in CLINICAL_PARTS]


@dataclass
class SectionRows:
    """A section and all its chunks, as loaded from the database."""

    section: ContextSection  # without chunks
    chunks: list[ContextChunk]  # every chunk of the section, unfiltered, in reading order


def assemble(
    hits: list[Hit],
    sections: dict[str, SectionRows],
    profile: str,
    *,
    top_k: int = TOP_K,
    section_cap: int = SECTION_CAP,
    budget: int = CONTEXT_BUDGET,
) -> list[ContextSection]:
    top = hits[:top_k]
    order: dict[str, list[str]] = {}  # section id -> hit ids, best first
    for h in top:
        order.setdefault(h.section_id, []).append(h.id)

    out: list[ContextSection] = []
    used = 0
    for sid, hit_ids in order.items():
        rows = sections.get(sid)
        if rows is None:
            continue
        visible = [
            ContextChunk(c.id, c.ord, parts) for c in rows.chunks if (parts := visible_parts(c.parts, profile))
        ]
        chosen = [c for c in visible if c.id in hit_ids]
        expanded = False
        if len(hit_ids) >= 2 and len(visible) > len(chosen) and sum(c.chars for c in visible) <= section_cap:
            chosen, expanded = visible, True
        if not chosen:
            continue
        sec = ContextSection(**{**rows.section.__dict__, "chunks": chosen, "expanded": expanded, "hit_ids": hit_ids})
        if out and used + sec.chars > budget:
            continue
        out.append(sec)
        used += sec.chars
    return out


_SECTIONS_SQL = """
SELECT s.id, s.document_id, d.title, d.source, d.year, d.reviewed_at, s.path,
       COALESCE(s.url, d.url), c.id, c.ord, c.parts
FROM sections s
JOIN documents d ON d.id = s.document_id
JOIN chunks c ON c.section_id = s.id
WHERE s.id = ANY(%(ids)s)
  AND c.audience IN ('all', %(profile)s)
ORDER BY s.id, c.ord
"""


async def load_sections(conn: AsyncConnection, section_ids: list[str], profile: str) -> dict[str, SectionRows]:
    cur = await conn.execute(_SECTIONS_SQL, {"ids": section_ids, "profile": profile})
    out: dict[str, SectionRows] = {}
    for sid, doc_id, doc_title, source, year, reviewed_at, path, url, cid, ord_, parts in await cur.fetchall():
        rows = out.get(sid)
        if rows is None:
            sec = ContextSection(sid, doc_id, doc_title, source, year, reviewed_at, list(path), url)
            rows = out[sid] = SectionRows(sec, [])
        rows.chunks.append(ContextChunk(cid, ord_, parts))
    return out


async def build_context(conn: AsyncConnection, hits: list[Hit], profile: str, *, top_k: int = TOP_K) -> list[ContextSection]:
    section_ids = list(dict.fromkeys(h.section_id for h in hits[:top_k]))
    if not section_ids:
        return []
    return assemble(hits, await load_sections(conn, section_ids, profile), profile, top_k=top_k)
