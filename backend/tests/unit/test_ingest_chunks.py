"""Ingestion, second half: Chunk, Enrich, Embed (cache), content hash, substance matching."""

from types import SimpleNamespace

import pytest

from app.llm.fake_client import FakeLLMClient
from app.pipeline.retrieval.substances import SubstanceDictionary, default_dictionary, fold
from ingest.chunk import CHUNK_MAX, chunk_document, short_title, slugify
from ingest.embed import EmbeddingCache, embed_texts
from ingest.enrich import enrich
from ingest.load import content_hash
from ingest.rules import ebook, interacoes
from ingest.structure import Node


def _label(title, *texts):
    return Node(level=3, title=title, blocks=[("p", t) for t in texts])


def _entry(title, *labels, blocks=()):
    return Node(level=2, title=title, blocks=list(blocks), children=list(labels))


def _doc(*chapters):
    return Node(level=0, title="", children=list(chapters))


# ---------------------------------------------------------------- ids


def test_slug_and_short_title():
    assert slugify("Dicas de redução de danos") == "dicas-de-reducao-de-danos"
    assert short_title("GHB (Ácido gama-hidroxibutírico) / GBL (gama-Butirolactona)") == "GHB"
    assert short_title("Viagra | Sildenafila | Tadalafila") == "Viagra"
    assert short_title("Poppers (nitritos de alquila) + Viagra (sildenafila/tadalafila)") == "Poppers + Viagra"
    assert short_title("Footing (inserção do pé) e Fisting (inserção da mão)") == "Footing e Fisting"


# ---------------------------------------------------------------- chunk


def test_labels_mode_merges_tiny_labels_and_names_identification_group():
    root = _doc(
        Node(level=1, title=ebook.SUBSTANCES, children=[
            _entry(
                "💧 GHB",
                _label("Sinônimos", "G, Gi"),
                _label("Classe", "Depressor."),
                _label("Efeitos esperados", "x" * 400),
                _label("Dicas de redução de danos", "y" * 600),
            )
        ])
    )
    sections, chunks = chunk_document("ebook", "Ebook", root, ebook)
    assert [s.id for s in sections] == ["ebook/ghb"]
    assert [c.id for c in chunks] == [
        "ebook/ghb/identificacao",
        "ebook/ghb/dicas-de-reducao-de-danos",
    ]
    assert [p.heading for p in chunks[0].parts] == ["Sinônimos", "Classe", "Efeitos esperados"]
    assert chunks[0].path[-1] == "Identificação · Efeitos esperados"


def test_labels_mode_splits_long_labels_at_block_boundaries():
    paragraphs = [f"parágrafo {i} " + "z" * 390 for i in range(8)]  # ~3.2k chars
    root = _doc(Node(level=1, title="Cap", children=[_entry("Entrada", _label("Longo", *paragraphs))]))
    _, chunks = chunk_document("d", "Doc", root, SimpleNamespace())
    assert [c.id for c in chunks] == ["d/entrada/longo-1", "d/entrada/longo-2", "d/entrada/longo-3"]
    assert all(len(c.text) <= CHUNK_MAX for c in chunks)
    assert "".join(c.text for c in chunks).count("parágrafo") == 8


def test_whole_mode_keeps_a_pair_in_one_chunk_with_typed_parts():
    pair = _entry(
        "Álcool + GHB/GBL",
        _label("Tipos de substâncias (combinação)", "Depressor + Depressor."),
        _label("Diferenciais", "Opioides."),
        _label("Manejo clínico agudo", "Suporte."),
    )
    root = _doc(Node(level=1, title=interacoes.PAIRS, blocks=[("p", "Introdução.")], children=[pair]))
    sections, chunks = chunk_document("interacoes", "Interações", root, interacoes)
    assert [s.id for s in sections] == [
        "interacoes/interacoes-entre-substancias-e-policonsumo",
        "interacoes/alcool-ghb-gbl",
    ]
    pair_chunk = chunks[-1]
    assert pair_chunk.id == "interacoes/alcool-ghb-gbl"
    assert [p.kind for p in pair_chunk.parts] == ["tipos", "diagnosticos_diferenciais", "manejo_clinico"]


def test_duplicate_slugs_get_a_suffix():
    root = _doc(Node(level=1, title="Cap", children=[
        _entry("Riscos", _label("A", "x" * 400), _label("A", "y" * 400)),
    ]))
    _, chunks = chunk_document("d", "Doc", root, SimpleNamespace())
    assert [c.id for c in chunks] == ["d/riscos/a", "d/riscos/a-2"]


# ---------------------------------------------------------------- enrich


def test_enrich_uses_section_title_substances_else_text():
    root = _doc(
        Node(level=1, title=interacoes.PAIRS, children=[
            _entry("Álcool + Cetamina", _label("Efeitos", "Pode parecer com intoxicação por GHB."))
        ]),
        Node(level=1, title=interacoes.RD, children=[
            _entry("Geral", _label("Texto", "Evite misturar álcool e benzodiazepínicos."))
        ]),
    )
    sections, chunks = chunk_document("interacoes", "Interações", root, interacoes)
    enrich(sections, chunks, default_dictionary())
    by_id = {c.id: c for c in chunks}
    assert by_id["interacoes/alcool-cetamina"].substances == ["alcool", "cetamina"]  # not ghb
    assert by_id["interacoes/geral/texto"].substances == ["alcool", "benzodiazepinicos"]
    assert by_id["interacoes/alcool-cetamina"].embed_text.startswith("Interações › Álcool + Cetamina\n")


def test_substance_matching_folds_accents_plurals_and_skips_ambiguous_slang():
    d = SubstanceDictionary({"substances": {
        "cocaina": {"name": "Cocaína", "terms": ["cocaína", "crack"], "ambiguous": ["pó"]},
        "opioides": {"name": "Opioides", "terms": ["opioide"], "ambiguous": []},
    }})
    assert fold("Cocaína/Crack") == "cocaina crack"
    assert d.find("uso de COCAINA") == ["cocaina"]
    assert d.find("os opioides") == ["opioides"]
    assert d.find("um pó branco") == []
    assert d.find("um pó branco", include_ambiguous=True) == ["cocaina"]
    assert d.find("crackers") == []


def test_every_dictionary_entry_has_terms():
    for s in default_dictionary().substances:
        assert s.terms is not None, s.id


# ---------------------------------------------------------------- embed + hash


async def test_embed_uses_cache_and_batches(tmp_path):
    cache = EmbeddingCache(tmp_path / "cache.jsonl")
    client = FakeLLMClient(dimensions=4)
    vecs, new = await embed_texts(["a", "b", "a"], client, cache, model="m")
    assert new == 2 and len(vecs) == 3 and vecs[0] == vecs[2]
    assert client.embed_calls == [["a", "b"]]

    # A new cache object reads the file back: nothing to embed.
    cache2 = EmbeddingCache(tmp_path / "cache.jsonl")
    vecs2, new2 = await embed_texts(["b", "a"], client, cache2, model="m")
    # Stored as float32, like pgvector.
    assert new2 == 0 and vecs2[0] == pytest.approx(vecs[1], abs=1e-6)
    assert len(client.embed_calls) == 1

    # Another model is another cache entry.
    _, new3 = await embed_texts(["a"], client, cache2, model="other")
    assert new3 == 1


def test_content_hash_changes_with_chunks_and_model():
    root = _doc(Node(level=1, title="Cap", children=[_entry("E", _label("A", "texto"))]))
    sections, chunks = chunk_document("d", "Doc", root, SimpleNamespace())
    doc = {"id": "d", "title": "Doc", "source": "S"}
    h1 = content_hash(doc, sections, chunks, "m", None)
    assert h1 == content_hash(doc, sections, chunks, "m", None)
    assert h1 != content_hash(doc, sections, chunks, "m2", None)
    chunks[0].parts[0].text = "outro"
    assert h1 != content_hash(doc, sections, chunks, "m", None)
