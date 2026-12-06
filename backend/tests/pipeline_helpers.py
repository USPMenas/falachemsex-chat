"""Builders for pipeline tests: fake retrieval results and scripted model outputs."""

from __future__ import annotations

from datetime import date

from app.pipeline.retrieval.context import ContextChunk, ContextSection
from app.pipeline.retrieval.retrieve import Retrieval
from app.pipeline.retrieval.search import Hit, QuerySubstances


def section(sid="interacoes/alcool-ghb", title="Álcool + GHB", text="Risco de depressão respiratória.", reviewed=None):
    doc = sid.split("/")[0]
    return ContextSection(
        id=sid,
        document_id=doc,
        document_title="Interações entre substâncias" if doc == "interacoes" else "Ebook FalaChemsex",
        source="Equipe FalaChemsex",
        year=2026,
        reviewed_at=reviewed,
        path=["Doc", title],
        chunks=[ContextChunk(f"{sid}/c1", 0, [{"kind": "texto", "heading": "Riscos", "text": text}])],
        hit_ids=[f"{sid}/c1"],
    )


def retrieval(*sections, weak=False, similarity=0.6) -> Retrieval:
    hits = [Hit(s.chunks[0].id, s.id, s.document_id, [], similarity, 0.03) for s in sections]
    return Retrieval(QuerySubstances([] if weak else ["ghb"], []), hits if not weak else [], list(sections))


def classification(
    route="in_scope", urgency="none", attention=False, query="Riscos de álcool com GHB?", reason="interaction_question"
):
    return {"route": route, "urgency": urgency, "attention": attention, "search_query": query, "reason_code": reason}


def draft(content="A mistura de álcool com GHB aumenta o risco de depressão respiratória.", level="attention", ids=("S1",), coverage="full"):
    return {"content": content, "safetyLevel": level, "sourceIds": list(ids), "coverage": coverage}


class FakeRetriever:
    def __init__(self, result: Retrieval | Exception):
        self.result = result
        self.calls: list[tuple[str, str]] = []

    async def __call__(self, question: str, profile: str) -> Retrieval:
        self.calls.append((question, profile))
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


__all__ = ["date", "section", "retrieval", "classification", "draft", "FakeRetriever"]


def verdict(violations=(), unsupported=(), raise_to="normal", support="S1"):
    """A judge output: every checklist item answered; `violations` = item ids answered yes."""
    from app.pipeline.check.judge import checklist

    return {
        "claims": [{"claim": "afirmação sustentada", "support": support}]
        + [{"claim": c, "support": "unsupported"} for c in unsupported],
        "checklist": {i.id: {"violation": i.id in violations, "quote": "frase ruim" if i.id in violations else ""} for i in checklist()},
        "raise_to": raise_to,
    }
