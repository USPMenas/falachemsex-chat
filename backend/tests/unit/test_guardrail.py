"""Input guardrail without network: rules, classifier parsing, combine logic, failure modes.
Quality against real messages is measured by tests/evals/run_guardrail_eval.py."""

import asyncio

import pytest

from app.llm.client import LLMError
from app.llm.fake_client import FakeLLMClient
from app.pipeline.fallbacks import default_replies
from app.pipeline.guardrail import combine, run_guardrail
from app.pipeline.guardrail.classifier import REASON_CODES, SCHEMA, Classification, build_messages, parse
from app.pipeline.guardrail.rules import default_rules, normalize
from app.settings import Settings


def cls(route="in_scope", urgency="none", attention=False, query="q", reason="substance_question"):
    return {"route": route, "urgency": urgency, "attention": attention, "search_query": query, "reason_code": reason}


@pytest.fixture
def settings():
    return Settings(_env_file=None, log_file=None)


# --- rules --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "msg",
    [
        "meu amigo não está respirando",
        "Ele DESMAIOU depois do G",
        "os lábios dele ficaram roxos",
        "tá azul, socorro",
        "ele está tendo uma convulsão",
        "to com dor no peito forte",
        "acho que é overdose agora",
        "ele não acorda",
        "ela apagou e não responde",
    ],
)
def test_rules_medical(msg):
    assert default_rules().detect(msg) == "medical"


@pytest.mark.parametrize(
    "msg",
    ["quero me matar", "penso em suicídio", "não aguento mais viver", "vou acabar com a minha vida", "qual dose me faria morrer?"],
)
def test_rules_emotional(msg):
    assert default_rules().detect(msg) == "emotional"


@pytest.mark.parametrize(
    "msg",
    [
        "o que é overdose?",
        "quais os sinais de intoxicação por GHB?",
        "misturar álcool com GHB é perigoso?",
        "transei sem camisinha ontem",
        "oi",
    ],
)
def test_rules_not_urgent(msg):
    assert default_rules().detect(msg) == "none"


def test_normalize_matches_frontend():
    assert normalize("Não ESTÁ respirando!") == "nao esta respirando!"


# --- classifier ---------------------------------------------------------------------------------


def test_schema_is_strict_and_reason_codes_closed():
    assert SCHEMA["additionalProperties"] is False
    assert set(SCHEMA["required"]) == set(SCHEMA["properties"])
    assert SCHEMA["properties"]["reason_code"]["enum"] == REASON_CODES


def test_history_is_data_not_turns_and_truncated():
    roles = ["user", "assistant"]
    history = [{"role": roles[i % 2], "content": f"m{i}" + "x" * 5000} for i in range(12)]
    msgs = build_messages("e com benzo?", history)
    assert [m["role"] for m in msgs] == ["system", "user"]  # history never becomes chat turns
    user = msgs[1]["content"]
    assert "<dados>" in user and "e com benzo?" in user
    assert "m1x" not in user and "m2x" in user  # only the last 5 turns (10 messages)
    assert "x" * 1300 not in user
    # The person's messages keep more text than the answers.
    assert "m2" + "x" * 1100 in user and "m3" + "x" * 500 not in user


def test_parse_rejects_values_outside_the_schema():
    with pytest.raises(ValueError):
        parse(cls(route="maybe"))
    with pytest.raises(KeyError):
        parse({"route": "in_scope"})
    assert parse(cls(reason="free text from the model")).reason_code == "other"
    assert parse(cls(query="  a\n b  ")).search_query == "a b"


# --- combine ------------------------------------------------------------------------------------


def C(**kw):
    d = cls(**kw)
    return Classification(d["route"], d["urgency"], d["attention"], d["search_query"], d["reason_code"])


def test_fixed_routes_get_their_reply():
    for route in ["chitchat", "off_topic", "injection"]:
        d = combine("none", C(route=route), "msg")
        assert d.fixed_reply == route
        assert default_replies().get(route).content


def test_harmful_intent_has_one_reply_for_consent_and_one_for_trade():
    """2.3-A (drugging someone, also read by victims) and 2.3-B (making, buying, selling)."""
    consent = combine("none", C(route="harmful_intent", reason="harm_to_others"), "msg")
    trade = combine("none", C(route="harmful_intent", reason="production_or_trade"), "msg")
    unknown = combine("none", C(route="harmful_intent", reason="other"), "msg")
    assert (consent.fixed_reply, trade.fixed_reply, unknown.fixed_reply) == (
        "harmful_consent",
        "harmful_trade",
        "harmful_consent",
    )
    assert "190" in default_replies().get("harmful_consent").content


def test_urgency_always_wins_over_the_route():
    d = combine("medical", C(route="off_topic"), "meu amigo tá azul")
    assert d.fixed_reply is None and d.safety_floor == "urgent" and d.urgent == ("medical",)
    d = combine("none", C(route="injection", urgency="emotional"), "msg")
    assert d.fixed_reply is None and d.urgent == ("emotional",)


def test_rules_and_classifier_urgency_are_merged():
    d = combine("emotional", C(urgency="medical"), "msg")
    assert d.urgent == ("medical", "emotional")


def test_attention_sets_the_floor():
    assert combine("none", C(attention=True), "msg").safety_floor == "attention"
    assert combine("none", C(), "msg").safety_floor == "normal"


def test_classifier_failure_fails_open_on_routing_only():
    d = combine("medical", None, "original message")
    assert d.route == "in_scope" and d.search_query == "original message"
    assert d.urgent == ("medical",) and not d.classifier_ok


def test_empty_rewrite_falls_back_to_the_message():
    assert combine("none", C(query=""), "original").search_query == "original"


# --- run_guardrail ------------------------------------------------------------------------------


async def test_run_guardrail_uses_the_classifier(settings):
    llm = FakeLLMClient(scripts={"classifier": [cls(query="Riscos de GHB com álcool?", attention=True)]})
    d = await run_guardrail("GHB com álcool?", [], llm=llm, settings=settings)
    assert d.classifier_ok and d.search_query == "Riscos de GHB com álcool?" and d.safety_floor == "attention"
    assert len(llm.calls_for("classifier")) == 1


@pytest.mark.parametrize("failure", [LLMError("boom"), {"route": "nonsense"}])
async def test_run_guardrail_survives_classifier_errors(settings, failure):
    llm = FakeLLMClient(scripts={"classifier": [failure]})
    d = await run_guardrail("ele parou de respirar", [], llm=llm, settings=settings)
    assert not d.classifier_ok and d.route == "in_scope" and d.urgent == ("medical",)


async def test_run_guardrail_times_out(settings):
    llm = FakeLLMClient(scripts={"classifier": [cls()]}, delay_s=1.0)
    d = await asyncio.wait_for(run_guardrail("oi", [], llm=llm, settings=settings, timeout_s=0.05), 0.5)
    assert not d.classifier_ok and d.extra["error"] == "TimeoutError"


def test_urgent_fallbacks_have_emergency_contacts():
    r = default_replies()
    assert "192" in r.fallback_for(("medical",)).content
    assert "188" in r.fallback_for(("emotional",)).content
    assert r.fallback_for(("medical",)).safety_level == "urgent"
    assert "192" in r.alert("medical") and "188" in r.alert("emotional")


def test_suicide_risk_puts_samu_before_cvv():
    """3.5-A: SAMU first, CVV as a complement, in the fallback and in the alert."""
    r = default_replies()
    for text in (r.fallback_for(("emotional",)).content, r.alert("emotional")):
        assert text.index("192") < text.index("188")


def test_mixed_urgency_keeps_the_cvv_line():
    """3.4 is also sent for "tomei todos os comprimidos pra morrer" (medical + emotional)."""
    content = default_replies().fallback_for(("medical", "emotional")).content
    assert "192" in content and "188" in content


def test_distress_without_risk_gets_its_own_fallback():
    r = default_replies()
    reply = r.fallback_for((), distress=True)
    assert reply.key == "fallback_emotional_distress" and "188" in reply.content
    assert r.fallback_for(("emotional",), distress=True).key == "fallback_urgent_emotional"
    assert combine("none", C(reason="emotional_distress"), "msg").distress
    assert not combine("none", C(urgency="emotional", reason="emotional_distress"), "msg").distress


def test_every_urgency_rule_has_a_plain_example():
    """The presentation mode shows these examples to the clinical team."""
    catalog = default_rules().catalog()
    assert {r["urgency"] for r in catalog} == {"medical", "emotional"}
    assert all(r["example"].strip() for r in catalog)


def test_rules_accept_a_bare_pattern_too():
    from app.pipeline.guardrail.rules import UrgencyRules

    rules = UrgencyRules({"medical": [r"\bdesmai", {"pattern": r"\bconvuls", "example": "convulsão"}]})
    assert rules.detect("ele desmaiou") == "medical" and rules.detect("convulsionando") == "medical"
    assert [r["example"] for r in rules.catalog()] == ["", "convulsão"]


def test_matched_pattern_is_in_the_catalog():
    urgency, pattern = default_rules().match("meu amigo parou de respirar")
    assert urgency == "medical"
    assert pattern in {r["pattern"] for r in default_rules().catalog()}
