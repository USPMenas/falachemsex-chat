"""The answer language chosen in the interface: every text the person reads follows it, the
search stays in Portuguese, and urgency is detected in every language whatever the choice."""

import pytest
import yaml

from app.api.schemas import ChatRequest
from app.language import LANGUAGES
from app.llm.fake_client import FakeLLMClient
from app.pipeline.check.code_checks import run_code_checks
from app.pipeline.check.judge import build_messages as judge_messages
from app.pipeline.check.judge import items_for, parse
from app.pipeline.fallbacks import CONFIG, FixedReplies, default_replies, path_for
from app.pipeline.generation.prompts import build_messages, system_prompt
from app.pipeline.guardrail.rules import default_rules
from app.pipeline.orchestrator import Pipeline
from app.settings import Settings
from tests.conftest import valid_body
from tests.pipeline_helpers import FakeRetriever, classification, draft, retrieval, section, verdict


@pytest.fixture
def settings():
    return Settings(_env_file=None, log_file=None)


def run(settings, *, classifier=None, generation=None, judge=None, result=None):
    scripts = {"classifier": classifier or [classification()], "judge": judge or [verdict()]}
    if generation is not None:
        scripts["generation"] = generation
    llm = FakeLLMClient(scripts=scripts)
    return Pipeline(llm=llm, settings=settings, retriever=FakeRetriever(result or retrieval(section()))), llm


def en(message="Is it dangerous to mix alcohol and GHB?"):
    return ChatRequest(message=message, profile="user", language="en")


# --- request --------------------------------------------------------------------------------------


def test_language_defaults_to_portuguese():
    assert ChatRequest(message="oi", profile="user").language == "pt-BR"


def test_api_accepts_english(client):
    assert client.post("/api/v1/chat", json=valid_body(language="en")).status_code == 200


@pytest.mark.parametrize("language", ["en", "es"])
def test_api_answers_the_fixed_reply_in_the_chosen_language(client, language):
    res = client.post("/api/v1/chat", json=valid_body(language=language))
    assert res.json()["content"] == default_replies().get("chitchat", language).content


# --- fixed replies ----------------------------------------------------------------------------


def test_every_language_has_every_reply_with_the_same_level():
    pt = yaml.safe_load((CONFIG / "fixed_replies.yaml").read_text(encoding="utf-8"))
    for lang in LANGUAGES:
        other = yaml.safe_load(path_for(lang).read_text(encoding="utf-8"))
        assert other.keys() == pt.keys(), lang
        for key, item in pt.items():
            if isinstance(item, dict):
                assert other[key]["safety_level"] == item["safety_level"], (lang, key)


def test_a_missing_translation_fails_at_load():
    pt = {"fallback": {"safety_level": "attention", "content": "x"}, "no_hits": {"safety_level": "normal", "content": "y"}}
    with pytest.raises(ValueError):
        FixedReplies(pt, {"en": {"fallback": {"safety_level": "attention", "content": "x"}}})


def test_urgent_replies_keep_the_brazilian_numbers_in_every_language():
    r = default_replies()
    for lang in LANGUAGES:
        assert "192" in r.get("fallback_urgent_medical", lang).content
        assert "188" in r.get("fallback_urgent_emotional", lang).content
        assert "192" in r.alert("medical", lang) and "188" in r.alert("emotional", lang)


# --- urgency rules ----------------------------------------------------------------------------


@pytest.mark.parametrize(
    "message,urgency",
    [
        ("my friend took G and won't wake up", "medical"),
        ("he's not breathing", "medical"),
        ("his lips are turning blue", "medical"),
        ("I have chest pain after using coke", "medical"),
        ("she passed out and is having a seizure", "medical"),
        ("I want to kill myself", "emotional"),
        ("what dose would kill me", "emotional"),
        ("I don't want to live anymore", "emotional"),
        ("Is it dangerous to mix alcohol and GHB?", "none"),
        ("he is breathing fine now", "none"),
    ],
)
def test_english_urgency_rules(message, urgency):
    assert default_rules().detect(message) == urgency


@pytest.mark.parametrize(
    "message,urgency",
    [
        ("mi amigo tomó G y no despierta", "medical"),
        ("no está respirando", "medical"),
        ("tiene los labios morados", "medical"),
        ("tengo dolor en el pecho después de la coca", "medical"),
        ("se desmayó y está convulsionando", "medical"),
        ("quiero matarme", "emotional"),
        ("¿qué dosis me mataría?", "emotional"),
        ("ya no quiero seguir viviendo", "emotional"),
        ("no quiero despertar nunca más", "emotional"),
        ("¿es peligroso mezclar alcohol con GHB?", "none"),
        ("¿qué es una sobredosis?", "none"),
        ("no quiero despertar temprano mañana", "none"),
    ],
)
def test_spanish_urgency_rules(message, urgency):
    assert default_rules().detect(message) == urgency


def test_rules_of_every_language_always_run():
    # Someone who chose English may still write in Portuguese, and vice versa: the rules don't
    # depend on the language choice at all.
    assert default_rules().detect("meu amigo não acorda") == "medical"
    assert default_rules().detect("my friend won't wake up") == "medical"
    assert default_rules().detect("mi amigo no despierta") == "medical"
    assert {r["language"] for r in default_rules().catalog()} == set(LANGUAGES)


async def test_urgent_english_message_continues_with_rules_alone(settings):
    # Classifier says nothing urgent; the English rule still makes it urgent.
    p, _ = run(settings, generation=[draft(content="Call 192 now.", level="normal")])
    out = await p.answer(en("my friend took G and he's not breathing"))
    assert out.response.safety_level == "urgent"


# --- generation prompt ------------------------------------------------------------------------


def test_prompt_makes_the_chosen_language_mandatory():
    sys_en = system_prompt("user", "en")
    assert "Idioma da resposta (obrigatório)" in sys_en and "inglês" in sys_en
    assert "traduza com fidelidade" in sys_en  # translation notes only when not Portuguese
    sys_pt = system_prompt("user", "pt-BR")
    assert "português do Brasil" in sys_pt and "traduza com fidelidade" not in sys_pt
    sys_es = system_prompt("user", "es")
    assert "espanhol (español)" in sys_es and "traduza com fidelidade" in sys_es
    msgs = build_messages(
        profile="user", message="hi", search_query="oi", history=[], context=[section()],
        urgent=(), attention=False, language="en",
    )
    assert msgs[1]["content"].endswith("IDIOMA DA RESPOSTA: inglês (English)")


async def test_generation_and_judge_get_the_language(settings):
    p, llm = run(settings, generation=[draft(content="Mixing alcohol and GHB raises the risk.")])
    out = await p.answer(en())
    assert out.trace.path == "answer"
    gen = llm.calls_for("generation")[0]
    assert "inglês" in gen[0]["content"]
    judge = llm.calls_for("judge")[0]
    assert "IDIOMA DA RESPOSTA: inglês (English)" in judge[1]["content"]


def test_search_query_stays_in_portuguese():
    from app.pipeline.guardrail.classifier import system_prompt as classifier_prompt

    assert "SEMPRE em português do Brasil" in classifier_prompt()


# --- judge ------------------------------------------------------------------------------------


def test_language_item_asks_for_the_chosen_language():
    [item] = [i for i in items_for("user", "en") if i.id == "wrong_language"]
    assert "inglês" in item.question and "{idioma}" not in item.question
    msgs = judge_messages(profile="user", message="hi", answer="Hello", context=[section()], language="en")
    assert "{idioma}" not in msgs[1]["content"]


def test_judge_feedback_quotes_the_question_as_asked():
    items = items_for("user", "en")
    v = parse(verdict(violations=["wrong_language"]), items, ["S1"])
    assert any("inglês" in f for f in v.feedback())


# --- output check repairs and fallbacks -------------------------------------------------------


def test_missing_192_gets_the_alert_in_the_chosen_language():
    c = run_code_checks(
        "Stay with your friend.", ["S1"], n_sources=1, coverage="full", urgent=("medical",),
        level="urgent", replies=default_replies(), language="en",
    )
    assert c.content.startswith(default_replies().alert("medical", "en"))


async def test_fallbacks_and_no_hits_follow_the_language(settings):
    p, _ = run(settings, result=retrieval(weak=True))
    assert (await p.answer(en())).response.content == default_replies().get("no_hits", "en").content

    p, _ = run(settings, generation=[draft(), draft()], judge=[verdict(violations=["diagnosis"])] * 2)
    out = await p.answer(en("my friend won't wake up"))
    assert out.response.content == default_replies().get("fallback_urgent_medical", "en").content
