"""sourceIds (S1…Sn) -> Citation objects and `reviewedAt` (the oldest review date of the sources used)."""

from __future__ import annotations

from app.api.schemas import Citation
from app.pipeline.retrieval.context import ContextSection


def build_citations(ids: list[str], context: list[ContextSection]) -> tuple[list[Citation], str | None]:
    by_sid = {f"S{i}": sec for i, sec in enumerate(context, 1)}
    citations: list[Citation] = []
    reviewed = []
    for sid in dict.fromkeys(ids):
        sec = by_sid.get(sid)
        if sec is None:
            continue
        citations.append(
            Citation(
                id=sec.id,
                # Document › entry ("Interações entre substâncias › Álcool + GHB/GBL"): the
                # chapter in between makes the source list hard to read.
                title=f"{sec.document_title} › {sec.path[-1]}" if len(sec.path) > 1 else sec.document_title,
                publisher=sec.source or None,
                year=sec.year,
                url=sec.url,
                document_id=sec.document_id,
                chunk_id=sec.hit_ids[0] if sec.hit_ids else (sec.chunks[0].id if sec.chunks else None),
                # Exactly what the model read: the section's chunks as filtered for the profile
                # (without the section heading, which the title already gives).
                excerpt="\n\n".join(c.markdown() for c in sec.chunks) or None,
            )
        )
        if sec.reviewed_at:
            reviewed.append(sec.reviewed_at)
    return citations, (min(reviewed).isoformat() if reviewed else None)
