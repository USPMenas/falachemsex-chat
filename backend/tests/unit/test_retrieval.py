"""Retrieval logic that runs without Postgres: ranking, fusion, profile filtering, expansion.
Quality against the real material is measured by tests/evals/run_evals.py."""

from app.pipeline.retrieval.context import CLINICAL_PARTS, ContextChunk, ContextSection, SectionRows, assemble
from app.pipeline.retrieval.retrieve import Retrieval
from app.pipeline.retrieval.search import Candidate, QuerySubstances, fuse, rankings
from app.pipeline.retrieval.substances import default_dictionary
from ingest.rules.interacoes import PART_KINDS


def cand(id_, subs=(), sim=0.5, text=0.0, section=None):
    return Candidate(id_, section or id_.rsplit("/", 1)[0], id_.split("/")[0], list(subs), sim, text)


def test_query_substances_strong_and_slang():
    d = default_dictionary()
    assert QuerySubstances.detect("posso misturar álcool com GHB?", d) == QuerySubstances(["alcool", "ghb"], [])
    assert QuerySubstances.detect("misturei G com bala", d) == QuerySubstances([], ["ghb", "mdma"])
    assert QuerySubstances.detect("md e maconha", d) == QuerySubstances(["maconha"], ["mdma"])


def test_substance_ranking_prefers_the_exact_pair_then_the_entry():
    qs = QuerySubstances(["alcool", "ghb"], [])
    cs = [
        cand("ebook/ghb/identificacao", ["ghb"], sim=0.9),
        cand("interacoes/alcool-cetamina", ["alcool", "cetamina"], sim=0.8),
        cand("interacoes/alcool-ghb", ["alcool", "ghb"], sim=0.6),
        cand("ebook/x/many", ["alcool", "ghb", "mdma", "cocaina"], sim=0.95),
        cand("ebook/sexo/intro", [], sim=0.99),
    ]
    order = [c.id for c in rankings(cs, qs)["substance"]]
    assert order[:2] == ["interacoes/alcool-ghb", "ebook/x/many"]
    assert "ebook/sexo/intro" not in order

    single = QuerySubstances(["ghb"], [])
    order = [c.id for c in rankings(cs, single)["substance"]]
    assert order[0] == "ebook/ghb/identificacao"  # no extra substances beats a pair


def test_text_ranking_only_has_matches():
    cs = [cand("a/1", text=0.0), cand("a/2", text=0.2), cand("a/3", text=0.5)]
    assert [c.id for c in rankings(cs, QuerySubstances([], []))["text"]] == ["a/3", "a/2"]


def test_fuse_rewards_agreement_between_lists():
    qs = QuerySubstances(["alcool", "ghb"], [])
    cs = [
        cand("ebook/cetamina/identificacao", ["cetamina"], sim=0.70),
        cand("interacoes/alcool-ghb", ["alcool", "ghb"], sim=0.69),
    ]
    hits = fuse(cs, qs)
    assert hits[0].id == "interacoes/alcool-ghb"
    assert hits[0].ranks == {"vector": 2, "substance": 1}

    vector_only = fuse(cs, qs, {"vector": 1.0})
    assert vector_only[0].id == "ebook/cetamina/identificacao"


def test_slang_only_question_halves_the_substance_weight():
    cs = [cand("interacoes/ghb-mdma", ["ghb", "mdma"], sim=0.5)]
    strong = fuse(cs, QuerySubstances(["ghb", "mdma"], []))[0].score
    slang = fuse(cs, QuerySubstances([], ["ghb", "mdma"]))[0].score
    assert slang < strong


def test_clinical_parts_are_interaction_part_kinds():
    assert CLINICAL_PARTS <= set(PART_KINDS)


def _section(sid, chunks):
    sec = ContextSection(sid, sid.split("/")[0], "Doc", "Equipe", 2025, None, ["Doc", "Cap", sid])
    return SectionRows(sec, [ContextChunk(cid, i, parts) for i, (cid, parts) in enumerate(chunks)])


def _parts(*kinds, size=100):
    return [{"kind": k, "heading": k.title(), "text": "x" * size} for k in kinds]


def _hits(*ids):
    qs = QuerySubstances([], [])
    return fuse([cand(i, sim=1 - n / 100, section=i if i.startswith("interacoes") else None) for n, i in enumerate(ids)], qs, {"vector": 1.0})


def test_user_profile_drops_clinical_parts():
    pair = "interacoes/alcool-ghb"
    sections = {pair: _section(pair, [(pair, _parts("efeitos", "manejo_clinico", "resumo_tecnico"))])}
    user = assemble(_hits(pair), sections, "user")
    pro = assemble(_hits(pair), sections, "health-professional")
    assert [p["kind"] for p in user[0].chunks[0].parts] == ["efeitos"]
    assert len(pro[0].chunks[0].parts) == 3
    assert "Manejo_Clinico" not in user[0].markdown()


def test_two_hits_in_a_section_expand_it_in_reading_order():
    sections = {
        "ebook/ghb": _section("ebook/ghb", [(f"ebook/ghb/{n}", _parts("intro")) for n in ["a", "b", "c", "d"]]),
    }
    ctx = assemble(_hits("ebook/ghb/d", "ebook/ghb/b"), sections, "user")
    assert ctx[0].expanded
    assert [c.id for c in ctx[0].chunks] == ["ebook/ghb/a", "ebook/ghb/b", "ebook/ghb/c", "ebook/ghb/d"]

    one = assemble(_hits("ebook/ghb/d"), sections, "user")
    assert not one[0].expanded and [c.id for c in one[0].chunks] == ["ebook/ghb/d"]


def test_large_sections_are_not_expanded_and_budget_is_respected():
    big = {"ebook/big": _section("ebook/big", [(f"ebook/big/{n}", _parts("intro", size=4000)) for n in "abc"])}
    ctx = assemble(_hits("ebook/big/a", "ebook/big/b"), big, "user", section_cap=6000)
    assert not ctx[0].expanded and len(ctx[0].chunks) == 2

    many = {f"ebook/s{i}": _section(f"ebook/s{i}", [(f"ebook/s{i}/a", _parts("intro", size=5000))]) for i in range(4)}
    ctx = assemble(_hits(*[f"ebook/s{i}/a" for i in range(4)]), many, "user", budget=12000)
    assert [s.id for s in ctx] == ["ebook/s0", "ebook/s1"]


def test_no_hits_only_for_off_topic_questions():
    hit = fuse([cand("ebook/a/b", sim=0.25)], QuerySubstances([], []))
    assert Retrieval(QuerySubstances([], []), hit, []).weak
    assert not Retrieval(QuerySubstances([], ["ghb"]), hit, []).weak  # slang keeps it on topic
    strong = fuse([cand("ebook/a/b", sim=0.5)], QuerySubstances([], []))
    assert not Retrieval(QuerySubstances([], []), strong, []).weak
