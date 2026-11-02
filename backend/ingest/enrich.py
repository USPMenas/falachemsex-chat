"""Enrich: substances[], audience and embed_text for each chunk.

substances: if the section title names substances (a substance entry, an interaction pair),
every chunk of the section gets exactly those; otherwise the chunk's own text is searched.
Only unambiguous `terms` from config/synonyms.yaml are used, never `ambiguous` slang.
"""

from __future__ import annotations

from app.pipeline.retrieval.substances import SubstanceDictionary
from ingest.chunk import Chunk, Section


def enrich(sections: list[Section], chunks: list[Chunk], dictionary: SubstanceDictionary) -> None:
    by_section = {s.id: s for s in sections}
    title_subs = {s.id: dictionary.find(s.path[-1]) for s in sections}
    for c in chunks:
        c.substances = title_subs[c.section_id] or dictionary.find(c.text)
        c.embed_text = embed_text(c, by_section[c.section_id])


def embed_text(chunk: Chunk, section: Section) -> str:
    """Section path + text. The chapter is left out of the path for entries: it's long and
    adds little ("Tipos de substâncias, efeitos farmacológicos e intoxicação")."""
    path = [section.path[0], *section.path[-1:]] + chunk.path[len(section.path):]
    lines = [" › ".join(path), ""]
    multi = len(chunk.parts) > 1
    for p in chunk.parts:
        if multi and p.heading:
            lines.append(f"{p.heading}:")
        lines.append(p.text)
        lines.append("")
    return "\n".join(lines).strip()
