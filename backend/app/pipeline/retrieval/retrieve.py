"""retrieve(): question -> hits (hybrid search) -> context sections for the model."""

from __future__ import annotations

from dataclasses import dataclass

from psycopg import AsyncConnection

from app.llm.client import LLMClient
from app.pipeline.retrieval.context import TOP_K, ContextSection, build_context
from app.pipeline.retrieval.search import Hit, QuerySubstances, search
from app.pipeline.retrieval.substances import SubstanceDictionary, default_dictionary
from app.settings import Settings

# Retrieval can only spot questions that are off topic altogether ("qual a capital da França?",
# "oi"): their best cosine similarity stays under ~0.30 and they name no substance. A question on
# topic that the material doesn't answer (krokodil, prices, the nearest CAPS) scores like an
# answerable one, so answer generation must still say when the context doesn't cover it.
# Set from tests/evals/retrieval.yaml; recheck after changing the embedding model.
MIN_SIMILARITY = 0.30


@dataclass
class Retrieval:
    substances: QuerySubstances
    hits: list[Hit]  # every matching chunk, best first
    context: list[ContextSection]

    @property
    def best_similarity(self) -> float:
        return max((h.similarity for h in self.hits), default=0.0)

    @property
    def weak(self) -> bool:
        """Nothing in the material is about the question: reply with the "no hits" message.
        Slang alone keeps a question on topic ("tina e gi juntos" scores 0.29)."""
        return self.best_similarity < MIN_SIMILARITY and not (self.substances.strong or self.substances.weak)


async def retrieve(
    question: str,
    profile: str,
    *,
    conn: AsyncConnection,
    llm: LLMClient,
    settings: Settings,
    dictionary: SubstanceDictionary | None = None,
    vector: list[float] | None = None,
    weights: dict[str, float] | None = None,
) -> Retrieval:
    """`vector` skips the embedding call (the eval runner caches question vectors)."""
    if vector is None:
        [vector] = await llm.embed([question], model=settings.embedding_model, dimensions=settings.embedding_dimensions)
    hits, qs = await search(
        conn,
        question,
        vector,
        profile=profile,
        model=settings.embedding_model,
        dictionary=dictionary or default_dictionary(),
        weights=weights,
    )
    context = await build_context(conn, hits, profile)
    return Retrieval(qs, hits, context)
