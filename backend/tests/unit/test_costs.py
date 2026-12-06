"""Cost estimates for the evals: price lookup and per-trace totals; the trace records one usage
entry per model call that returned."""

import pytest

from app.api.schemas import ChatRequest
from app.llm.fake_client import FakeLLMClient
from app.pipeline.costs import cost_usd, price
from app.pipeline.orchestrator import Pipeline
from app.settings import Settings
from tests.pipeline_helpers import FakeRetriever, classification, draft, retrieval, section, verdict


def test_price_matches_provider_model_ids():
    assert price("gpt-5.4-mini-2026-03-17") == (0.75, 4.50)
    assert price("openai/gpt-6.1-terra") == (1.0, 5.0)
    assert price("gpt-6-luna") == (0.10, 0.50)
    assert price("gpt-4o") is None


def test_price_other_providers_and_prefixes():
    assert price("anthropic/claude-haiku-5-5") == (0.10, 0.50)
    assert price("claude-haiku-5-5-20261007") == (0.10, 0.50)
    assert price("gemini/gemini-3.5-flash-lite") == (0.30, 2.50)
    assert price("gemini-2.5-flash-lite") == (0.10, 0.40)
    # gpt-5-nano must not match gpt-5.4-nano, nor the reverse
    assert price("gpt-5.4-nano") == (0.20, 1.25)
    assert price("gpt-5-nano-2025-08-07") == (0.05, 0.40)
    assert price("groq/openai/gpt-oss-120b") is None


def test_cost_of_a_trace():
    usage = [
        {"stage": "classifier", "model": "gpt-5.4-mini", "tokens": [1000, 100]},  # 0.00075 + 0.00045
        {"stage": "generation", "model": "gpt-6.1-terra", "tokens": [2000, 400]},  # 0.002 + 0.002
        {"stage": "judge", "model": "mystery-model", "tokens": [10, 10]},
    ]
    total, unknown = cost_usd(usage)
    assert total == pytest.approx(0.0052)
    assert unknown == ["mystery-model"]


async def test_trace_records_usage_per_call_including_regeneration():
    llm = FakeLLMClient(
        scripts={
            "classifier": [classification()],
            "generation": [draft(), draft()],
            "judge": [verdict(violations=["diagnosis"]), verdict()],
        }
    )
    p = Pipeline(llm=llm, settings=Settings(_env_file=None, log_file=None), retriever=FakeRetriever(retrieval(section())))
    out = await p.answer(ChatRequest(message="álcool com GHB?", profile="user"))
    assert [u["stage"] for u in out.trace.usage] == ["classifier", "generation", "judge", "generation", "judge"]


async def test_fixed_reply_costs_only_the_classifier():
    llm = FakeLLMClient(scripts={"classifier": [classification(route="chitchat")]})
    p = Pipeline(llm=llm, settings=Settings(_env_file=None, log_file=None), retriever=FakeRetriever(retrieval(section())))
    out = await p.answer(ChatRequest(message="oi", profile="user"))
    assert [u["stage"] for u in out.trace.usage] == ["classifier"]
