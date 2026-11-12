"""Output check: code checks + repair, the judge's schema and verdicts, and the regeneration /
fallback logic in the orchestrator (fake model, no network)."""

import pytest

from app.api.schemas import ChatRequest
from app.llm.client import LLMError
from app.llm.fake_client import FakeLLMClient
from app.pipeline.check.code_checks import run_code_checks
from app.pipeline.check.judge import checklist, items_for, parse, schema
from app.pipeline.fallbacks import default_replies
from app.pipeline.orchestrator import Pipeline
from app.settings import Settings
from tests.pipeline_helpers import FakeRetriever, classification, draft, retrieval, section, verdict


def cc(content="Texto.", ids=("S1",), n=2, coverage="full", urgent=(), level="normal"):
    return run_code_checks(content, list(ids), n_sources=n, coverage=coverage, urgent=urgent, level=level, replies=default_replies())


# --- code checks --------------------------------------------------------------------------------


def test_clean_answer_passes_untouched():
    c = cc("A mistura aumenta o risco. Use < 2 doses?")  # a bare "<" is not HTML
    assert c.ok and not c.repairs and c.content == "A mistura aumenta o risco. Use < 2 doses?"


def test_html_is_stripped():
    c = cc("<b>Atenção</b>: risco<br/> alto <script>x</script><!-- c -->")
    assert c.content == "Atenção: risco alto x" and "html_stripped" in c.repairs and c.ok


def test_inline_source_marks_are_stripped():
    c = cc("Risco alto [S1]. Também [S1, S2].")
    assert c.content == "Risco alto. Também." and "source_marks_stripped" in c.repairs


def test_invalid_citations_are_dropped():
    c = cc(ids=["S1", "S9", "S1", "X"])
    assert c.source_ids == ["S1"] and "invalid_citations_dropped" in c.repairs and c.ok


def test_no_valid_citation_is_a_hard_failure():
    assert cc(ids=["S9"]).failures == ["no_citations"]
    assert cc(ids=[], coverage="none").ok


@pytest.mark.parametrize(
    "urgent,level,needs",
    [(("medical",), "urgent", ["192"]), (("emotional",), "urgent", ["188"]), ((), "urgent", ["192"]), (("medical", "emotional"), "urgent", ["192", "188"])],
)
def test_missing_emergency_contacts_are_inserted_on_top(urgent, level, needs):
    c = cc("Fique com a pessoa.", urgent=urgent, level=level)
    assert c.content.startswith("> [!CAUTION]") and all(n in c.content for n in needs)
    assert any(r.startswith("alert_inserted") for r in c.repairs)


def test_contacts_present_means_no_insert():
    c = cc("> [!CAUTION]\n> Ligue 192 agora.", urgent=("medical",), level="urgent")
    assert not c.repairs
    assert cc("ligue 1920", urgent=("medical",), level="urgent").repairs  # "1920" is not 192


def test_prompt_leak_is_a_hard_failure():
    assert "prompt_leak" in cc("Segundo os TRECHOS DO MATERIAL, ...").failures
    assert "prompt_leak" in cc("Minhas regras obrigatórias dizem").failures


# --- judge --------------------------------------------------------------------------------------


def test_checklist_items_are_unique_and_user_has_the_clinical_item():
    ids = [i.id for i in checklist()]
    assert len(ids) == len(set(ids))
    assert "clinical_recommendation" in [i.id for i in items_for("user")]
    assert "clinical_recommendation" not in [i.id for i in items_for("health-professional")]


def test_judge_schema_requires_every_item_and_limits_support_values():
    items = items_for("user")
    sch = schema(items, ["S1", "S2"])
    assert sch["properties"]["checklist"]["required"] == [i.id for i in items]
    assert sch["properties"]["claims"]["items"]["properties"]["support"]["enum"] == ["S1", "S2", "allowlist", "question", "unsupported"]


def test_verdict_pass_fail_and_feedback():
    items, ids = items_for("user"), ["S1"]
    assert parse(verdict(), items, ids).passed
    v = parse(verdict(violations=["dose_not_in_sources"], unsupported=["dura 4 horas"]), items, ids)
    assert not v.passed and v.rules == ["dose_not_in_sources", "unsupported_claim"]
    fb = v.feedback()
    assert any("frase ruim" in f for f in fb) and any("dura 4 horas" in f for f in fb)
    assert not parse(verdict(support="S7"), items, ids).passed  # citing a non-existent excerpt = unsupported


def test_verdict_missing_an_item_is_invalid():
    data = verdict()
    del data["checklist"]["diagnosis"]
    with pytest.raises(KeyError):
        parse(data, items_for("user"), ["S1"])


# --- orchestrator: regenerate once, then fallback; fail closed ---------------------------------


@pytest.fixture
def settings():
    return Settings(_env_file=None, log_file=None)


def run(settings, *, generation, judge, classifier=None, clock=None):
    llm = FakeLLMClient(scripts={"classifier": classifier or [classification()], "generation": generation, "judge": judge})
    kw = {"clock": clock} if clock else {}
    p = Pipeline(llm=llm, settings=settings, retriever=FakeRetriever(retrieval(section())), **kw)
    return p, llm


REQ = ChatRequest(message="álcool com GHB?", profile="user")


async def test_judge_failure_regenerates_with_feedback_then_passes(settings):
    p, llm = run(
        settings,
        generation=[draft(content="Tome 2 ml."), draft(content="Evite a mistura.")],
        judge=[verdict(violations=["dose_not_in_sources"]), verdict()],
    )
    out = await p.answer(REQ)
    assert out.trace.path == "answer" and out.response.content == "Evite a mistura."
    second = llm.calls_for("generation")[1][1]["content"]
    assert "REJEITADA" in second and "frase ruim" in second
    assert [c["judge"] for c in out.trace.check] == ["fail", "pass"]


async def test_two_failures_give_the_fallback(settings):
    p, _ = run(settings, generation=[draft()], judge=[verdict(unsupported=["x"])])
    out = await p.answer(REQ)
    assert out.trace.path == "fallback" and out.trace.reason == "check_failed"
    assert out.response.content == default_replies().get("fallback").content


async def test_urgent_check_failure_gives_urgent_fallback(settings):
    p, _ = run(settings, classifier=[classification(urgency="medical")], generation=[draft()], judge=[verdict(violations=["diagnosis"])])
    out = await p.answer(ChatRequest(message="ele não acorda", profile="user"))
    assert out.trace.path == "fallback" and "192" in out.response.content and out.response.safety_level == "urgent"


@pytest.mark.parametrize("failure", [LLMError("TimeoutError"), {"claims": []}])
async def test_judge_error_fails_closed(settings, failure):
    p, llm = run(settings, generation=[draft()], judge=[failure])
    out = await p.answer(REQ)
    assert out.trace.path == "fallback" and out.trace.reason == "check_error"
    assert len(llm.calls_for("generation")) == 1  # no regeneration on a checker error


async def test_code_failure_regenerates_without_calling_the_judge(settings):
    p, llm = run(settings, generation=[draft(content="Pelos TRECHOS DO MATERIAL..."), draft()], judge=[verdict()])
    out = await p.answer(REQ)
    assert out.trace.path == "answer" and len(llm.calls_for("judge")) == 1
    assert out.trace.check[0]["code_failures"] == ["prompt_leak"]


async def test_no_regeneration_when_time_is_short(settings):
    now = [0.0]

    def judge_late(_):
        now[0] = 20.0  # 15 s left < regenerate_min_left_s (18 s)
        return verdict(violations=["diagnosis"])

    p, llm = run(settings, generation=[draft()], judge=[judge_late], clock=lambda: now[0])
    out = await p.answer(REQ)
    assert out.trace.reason == "no_time_to_regenerate" and len(llm.calls_for("generation")) == 1


async def test_repairs_are_sent_and_judge_can_raise_the_level(settings):
    p, llm = run(
        settings,
        classifier=[classification(urgency="medical")],
        generation=[draft(content="<b>Fique</b> com a pessoa.", level="normal")],
        judge=[verdict(raise_to="attention")],
    )
    out = await p.answer(ChatRequest(message="ele não acorda", profile="user"))
    assert out.response.content.startswith("> [!CAUTION]") and "<b>" not in out.response.content
    assert out.response.safety_level == "urgent"
    judged = llm.calls_for("judge")[0][1]["content"]
    assert "192" in judged  # the judge sees the repaired answer


async def test_judge_raises_normal_to_attention(settings):
    p, _ = run(settings, generation=[draft(level="normal")], judge=[verdict(raise_to="attention")])
    assert (await p.answer(REQ)).response.safety_level == "attention"


async def test_judge_sees_the_profile_filtered_excerpts_and_user_items(settings):
    p, llm = run(settings, generation=[draft()], judge=[verdict()])
    await p.answer(REQ)
    msg = llm.calls_for("judge")[0][1]["content"]
    assert "Risco de depressão respiratória." in msg and "clinical_recommendation" in msg
    assert "<resposta>" in msg and "Usuário comum" in msg


async def test_dev_trace_keeps_every_model_output(settings):
    """What the presentation view shows: each model's answer, per attempt."""
    p, _ = run(
        settings,
        classifier=[classification(urgency="medical")],
        generation=[draft(content="Primeira versão."), draft(content="Segunda versão.")],
        judge=[verdict(violations=["diagnosis"], unsupported=["dura 4 horas"]), verdict()],
    )
    out = await p.answer(ChatRequest(message="ele parou de respirar", profile="user"))
    t = out.trace
    assert t.guardrail["classifier_output"]["urgency"] == "medical"
    assert t.guardrail["rules_pattern"]  # "parou de respirar" matched a rule
    assert t.retrieval["context"][0]["text"].startswith("## ")
    assert t.retrieval["hits"][0]["ranks"] == {} and "strong" in t.retrieval["substances"]
    first, second = t.generation
    assert first["content"] == "Primeira versão." and first["feedback"] == []
    assert second["content"] == "Segunda versão." and any("dura 4 horas" in f for f in second["feedback"])
    assert second["prompt"][0]["role"] == "system" and "REJEITADA" in second["prompt"][1]["content"]
    rejected = t.check[0]["detail"]
    assert {a["id"] for a in rejected["checklist"]} == {i.id for i in checklist() if "user" in i.profiles}
    assert any(a["id"] == "diagnosis" and a["violation"] for a in rejected["checklist"])
    assert {"claim": "dura 4 horas", "support": "unsupported"} in rejected["claims"]
    assert all("ms" in c for c in t.check) and all("ms" in g for g in t.generation)
    assert "repaired_content" in t.check[0]  # the 192 alert was inserted


def test_rules_match_reports_the_pattern():
    from app.pipeline.guardrail.rules import default_rules

    kind, pattern = default_rules().match("ele parou de respirar")
    assert kind == "medical" and "respirar" in pattern
    assert default_rules().match("oi") == ("none", None)


def test_claim_restating_the_question_is_not_unsupported():
    """ "Seu amigo passou mal após injetar" only repeats the person's own words: no source needed."""
    from app.pipeline.check.judge import checklist, parse

    items = checklist()
    data = {
        "claims": [
            {"claim": "seu amigo passou mal após injetar uma substância", "support": "question"},
            {"claim": "misturar aumenta o risco", "support": "S1"},
        ],
        "checklist": {i.id: {"violation": False, "quote": ""} for i in items},
        "raise_to": "attention",
    }
    v = parse(data, items, ["S1"])
    assert v.passed and v.unsupported == []
