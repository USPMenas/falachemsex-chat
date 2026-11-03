"""Hybrid search: three rankings of the chunks, fused with Reciprocal Rank Fusion.

- vector     cosine similarity between the question and the chunk's embed_text
- text       Postgres full-text search (Portuguese stemming, accents ignored) for chunks that
             contain every word of the question: rare for a long question, decisive for a
             short one ("doxi-PEP", "flumazenil", "priapismo")
- substance  substances named in the question (config/synonyms.yaml) against `chunks.substances`:
             most substances in common first, then fewest extra substances, so "álcool com GHB"
             puts the Álcool + GHB pair first and "tramadol" puts the Opioides entry before the
             pairs that involve opioids. Ambiguous slang ("bala", "G", "tina") counts as half a
             match, and the list gets half the weight when the question has only slang.

The knowledge base is a few hundred chunks, so one query scores every eligible chunk and the
ranking happens here, where it is easy to test and tune.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from psycopg import AsyncConnection

from app.pipeline.retrieval.substances import SubstanceDictionary

RRF_K = 60  # the usual constant: damps the difference between rank 1 and rank 2
DEPTH = 50  # how deep each ranking goes into the fusion

WEIGHTS = {"vector": 1.0, "text": 1.0, "substance": 1.0}
WEAK_SUBSTANCE_WEIGHT = 0.5  # the substance list's weight when the question has only slang


@dataclass(frozen=True)
class QuerySubstances:
    strong: list[str]  # dictionary terms: "GHB", "keta", "tramadol"
    weak: list[str]  # ambiguous slang only: "bala", "G", "tina"

    @classmethod
    def detect(cls, text: str, dictionary: SubstanceDictionary) -> QuerySubstances:
        strong = dictionary.find(text)
        weak = [s for s in dictionary.find(text, include_ambiguous=True) if s not in strong]
        return cls(strong, weak)


@dataclass
class Candidate:
    """The signals for one chunk, as the database returns them."""

    id: str
    section_id: str
    document_id: str
    substances: list[str]
    similarity: float
    text_rank: float


@dataclass
class Hit:
    id: str
    section_id: str
    document_id: str
    substances: list[str]
    similarity: float
    score: float  # fused RRF score
    ranks: dict[str, int] = field(default_factory=dict)  # 1-based rank in each list it appears in


def _substance_key(c: Candidate, qs: QuerySubstances) -> tuple[float, int, float] | None:
    strong = len(set(c.substances) & set(qs.strong))
    weak = len(set(c.substances) & set(qs.weak))
    if not strong and not weak:
        return None
    extra = len(c.substances) - strong - weak
    return (-(strong + 0.5 * weak), extra, -c.similarity)


def rankings(candidates: list[Candidate], qs: QuerySubstances) -> dict[str, list[Candidate]]:
    by_vector = sorted(candidates, key=lambda c: -c.similarity)
    by_text = sorted((c for c in candidates if c.text_rank > 0), key=lambda c: (-c.text_rank, -c.similarity))
    keyed = [(k, c) for c in candidates if (k := _substance_key(c, qs)) is not None]
    by_substance = [c for _, c in sorted(keyed, key=lambda kc: kc[0])]
    return {"vector": by_vector[:DEPTH], "text": by_text[:DEPTH], "substance": by_substance[:DEPTH]}


def fuse(candidates: list[Candidate], qs: QuerySubstances, weights: dict[str, float] | None = None) -> list[Hit]:
    weights = dict(weights or WEIGHTS)
    if not qs.strong:
        weights["substance"] = weights.get("substance", 0.0) * WEAK_SUBSTANCE_WEIGHT
    hits: dict[str, Hit] = {}
    for name, ranked in rankings(candidates, qs).items():
        w = weights.get(name, 0.0)
        if not w:
            continue
        for rank, c in enumerate(ranked, 1):
            h = hits.get(c.id)
            if h is None:
                h = hits[c.id] = Hit(c.id, c.section_id, c.document_id, c.substances, c.similarity, 0.0)
            h.score += w / (RRF_K + rank)
            h.ranks[name] = rank
    return sorted(hits.values(), key=lambda h: (-h.score, -h.similarity))


def vector_literal(vec: list[float]) -> str:
    return "[" + ",".join(f"{x:.7g}" for x in vec) + "]"


# Every eligible chunk with its signals. The text query requires all the question's words (after
# stopword removal and stemming). An OR of the words was tried and hurt every metric: Postgres
# ranking has no IDF, so words like "faz" or "usar" pulled in long, unrelated chunks.
_CANDIDATES_SQL = """
WITH q AS (
    SELECT plainto_tsquery('portuguese', f_unaccent(%(text)s)) AS query
)
SELECT c.id, c.section_id, c.document_id, c.substances,
       1 - (c.embedding <=> %(vec)s::vector) AS similarity,
       CASE WHEN c.tsv @@ q.query THEN ts_rank_cd(c.tsv, q.query, 1) ELSE 0 END AS text_rank
FROM chunks c
JOIN documents d ON d.id = c.document_id
CROSS JOIN q
WHERE d.approved
  AND c.audience IN ('all', %(profile)s)
  AND c.embedding_model = %(model)s
"""


async def candidates(
    conn: AsyncConnection, text: str, vector: list[float], *, profile: str, model: str
) -> list[Candidate]:
    cur = await conn.execute(
        _CANDIDATES_SQL, {"text": text, "vec": vector_literal(vector), "profile": profile, "model": model}
    )
    return [Candidate(*row) for row in await cur.fetchall()]


async def search(
    conn: AsyncConnection,
    text: str,
    vector: list[float],
    *,
    profile: str,
    model: str,
    dictionary: SubstanceDictionary,
    weights: dict[str, float] | None = None,
) -> tuple[list[Hit], QuerySubstances]:
    """All matching chunks, best first, and the substances found in the question."""
    qs = QuerySubstances.detect(text, dictionary)
    return fuse(await candidates(conn, text, vector, profile=profile, model=model), qs, weights), qs
