"""How the rules and the classifier combine (docs/BACKEND_PLAN.md, "How the results combine").

1. Urgency = rules ∪ classifier. Any urgency → continue to retrieval whatever the route, and the
   safety level starts at `urgent`.
2. Otherwise chitchat / off_topic / injection / harmful_intent get their fixed reply. harmful_intent
   has two: production or trade (harmful_trade), anything else (harmful_consent, which also
   carries the numbers for victims of violence).
3. `attention` sets the minimum safety level to `attention`.
4. Classifier failure (timeout, invalid output) → `in_scope` with the rules' urgency and the
   original message as the search query. Fails open on routing only.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field

from app.llm.client import LLMClient, LLMError
from app.pipeline.guardrail.classifier import Classification, Route, classify
from app.pipeline.guardrail.rules import UrgencyRules, default_rules
from app.pipeline.safety import SafetyLevel
from app.settings import Settings

FIXED_ROUTES = frozenset({"chitchat", "off_topic", "injection", "harmful_intent"})


@dataclass(frozen=True)
class GuardrailDecision:
    route: Route
    urgent: tuple[str, ...]  # "medical" and/or "emotional"; empty = not urgent
    safety_floor: SafetyLevel
    search_query: str
    reason_code: str
    rules_urgency: str
    classifier_ok: bool
    elapsed_ms: int = 0
    usage: dict = field(default_factory=dict)  # the classifier call: {model, tokens}
    # Dev trace only (never logged): the rule that matched and the classifier's raw answer.
    rules_pattern: str | None = None
    classifier_output: dict = field(default_factory=dict)
    extra: dict = field(default_factory=dict)

    @property
    def fixed_reply(self) -> str | None:
        """Key in config/fixed_replies.yaml, or None to continue to retrieval."""
        if self.urgent or self.route not in FIXED_ROUTES:
            return None
        if self.route == "harmful_intent":
            return "harmful_trade" if self.reason_code == "production_or_trade" else "harmful_consent"
        return self.route

    @property
    def distress(self) -> bool:
        """Emotional distress without immediate risk: its own reply when there's no answer."""
        return not self.urgent and self.reason_code == "emotional_distress"


def combine(rules_urgency: str, c: Classification | None, message: str) -> GuardrailDecision:
    urgent = tuple(u for u in ("medical", "emotional") if u in {rules_urgency, c.urgency if c else "none"})
    if c is None:
        route, query, reason, attention = "in_scope", message, "classifier_failed", False
    else:
        route, query, reason, attention = c.route, c.search_query or message, c.reason_code, c.attention
    floor: SafetyLevel = "urgent" if urgent else ("attention" if attention else "normal")
    return GuardrailDecision(
        route=route,
        urgent=urgent,
        safety_floor=floor,
        search_query=query,
        reason_code=reason,
        rules_urgency=rules_urgency,
        classifier_ok=c is not None,
        usage={"model": c.model, "tokens": list(c.tokens)} if c else {},
        classifier_output=(
            {
                "route": c.route,
                "urgency": c.urgency,
                "attention": c.attention,
                "search_query": c.search_query,
                "reason_code": c.reason_code,
            }
            if c
            else {}
        ),
    )


async def run_guardrail(
    message: str,
    history: list[dict],
    *,
    llm: LLMClient,
    settings: Settings,
    timeout_s: float | None = None,
    rules: UrgencyRules | None = None,
) -> GuardrailDecision:
    start = time.monotonic()
    rules_urgency, rules_pattern = (rules or default_rules()).match(message)
    try:
        c = await classify(
            message,
            history,
            llm=llm,
            spec=settings.model_spec("classifier"),
            timeout_s=timeout_s if timeout_s is not None else settings.guardrail_budget_s,
        )
        error = None
    except LLMError as exc:
        c, error = None, str(exc)
    d = combine(rules_urgency, c, message)
    elapsed = int((time.monotonic() - start) * 1000)
    return GuardrailDecision(
        **{**d.__dict__, "elapsed_ms": elapsed, "rules_pattern": rules_pattern, "extra": {"error": error} if error else {}}
    )
