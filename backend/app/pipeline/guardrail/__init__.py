"""Input guardrail: deterministic urgency rules + a small-model classifier, combined into a route.

    decision = await run_guardrail(message, history, llm=..., settings=...)
"""

from app.pipeline.guardrail.combine import GuardrailDecision, combine, run_guardrail

__all__ = ["GuardrailDecision", "combine", "run_guardrail"]
