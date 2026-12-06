"""Runs the stages under the backend deadline and picks the fixed replies and fallbacks.

    guardrail -> retrieval -> generation -> output check -> response

Output check: code checks repair what they can (HTML, citations, missing 192/188). A hard code
failure or a judge failure regenerates once with the problems as feedback, if at least
`regenerate_min_left_s` of the deadline is left; a second failure, or a judge error or timeout,
is a fallback. LLM text that hasn't passed the judge is never sent.

Every path returns a ChatResponse (HTTP 200): the frontend retries 5xx, which would run the
whole pipeline twice, and an urgent message must still get its emergency guidance. The safety
level only goes up along the way.
"""

from __future__ import annotations

import asyncio
import logging
import time
import uuid
from dataclasses import dataclass, field
from typing import Awaitable, Callable, Protocol

from app.api.schemas import ChatRequest, ChatResponse
from app.llm.client import LLMClient, LLMError
from app.pipeline.budget import Deadline
from app.pipeline.check.code_checks import run_code_checks
from app.pipeline.check.judge import debug_view, judge
from app.pipeline.citations import build_citations
from app.pipeline.fallbacks import FixedReplies, FixedReply, default_replies
from app.pipeline.generation.generate import Draft, generate
from app.pipeline.guardrail import GuardrailDecision, run_guardrail
from app.pipeline.guardrail.rules import default_rules
from app.pipeline.retrieval.retrieve import Retrieval
from app.pipeline.safety import raise_level
from app.settings import Settings

log = logging.getLogger("app.pipeline")


class Retriever(Protocol):
    def __call__(self, question: str, profile: str) -> Awaitable[Retrieval]: ...


@dataclass
class Trace:
    """What happened, for the dev debug trace and the logs. Never holds the person's text
    except `search_query`, which only goes to the dev debug trace (never logged)."""

    path: str = ""  # answer | fixed_reply | no_hits | fallback
    reason: str = ""  # why a fixed reply / fallback was chosen
    stages_ms: dict[str, int] = field(default_factory=dict)
    guardrail: dict = field(default_factory=dict)
    retrieval: dict = field(default_factory=dict)
    generation: list[dict] = field(default_factory=list)
    check: list[dict] = field(default_factory=list)
    error_kind: str | None = None
    # One entry per model call that returned: {stage, model, tokens: [input, output]}.
    # Calls that failed or timed out may also have cost tokens; they aren't counted.
    usage: list[dict] = field(default_factory=list)


@dataclass
class Outcome:
    response: ChatResponse
    trace: Trace


def new_message_id() -> str:
    return f"msg_{uuid.uuid4().hex}"


class _Timer:
    def __init__(self, trace: Trace, name: str):
        self.trace, self.name = trace, name

    def __enter__(self):
        self.start = time.monotonic()
        return self

    def __exit__(self, *_):
        ms = int((time.monotonic() - self.start) * 1000)
        self.trace.stages_ms[self.name] = self.trace.stages_ms.get(self.name, 0) + ms


class _stamp_ms:
    """Puts the attempt's duration on its entry in `entries`, however the block exits."""

    def __init__(self, entries: list[dict], attempt: int):
        self.entries, self.attempt = entries, attempt

    def __enter__(self):
        self.start = time.monotonic()
        return self

    def __exit__(self, *_):
        for e in reversed(self.entries):
            if e.get("attempt") == self.attempt:
                e["ms"] = int((time.monotonic() - self.start) * 1000)
                break


class Pipeline:
    def __init__(
        self,
        *,
        llm: LLMClient,
        settings: Settings,
        retriever: Retriever,
        replies: FixedReplies | None = None,
        clock: Callable[[], float] = time.monotonic,
    ):
        self.llm = llm
        self.settings = settings
        self.retriever = retriever
        self.replies = replies or default_replies()
        self.clock = clock

    async def answer(self, req: ChatRequest) -> Outcome:
        trace = Trace()
        deadline = Deadline(self.settings.deadline_s, self.clock)
        urgent: tuple[str, ...] = ()
        try:
            return await self._answer(req, trace, deadline)
        except Exception as exc:  # noqa: BLE001 - a bug must still produce a safe answer
            trace.error_kind = type(exc).__name__
            log.error("pipeline_error", extra={"error_kind": trace.error_kind})
            urgent = tuple(trace.guardrail.get("urgent", ()))
            distress = not urgent and trace.guardrail.get("reason_code") == "emotional_distress"
            reply = self.replies.fallback_for(urgent, req.language, distress=distress)
            return self._fixed(reply, "normal", trace, "fallback", "internal_error")

    # --- paths ----------------------------------------------------------------------------------

    def _fixed(self, reply: FixedReply, floor: str, trace: Trace, path: str, reason: str) -> Outcome:
        trace.path, trace.reason = path, reason
        return Outcome(
            ChatResponse(message_id=new_message_id(), content=reply.content, safety_level=raise_level(floor, reply.safety_level)),
            trace,
        )

    def _no_hits(self, g: GuardrailDecision, trace: Trace, reason: str, language: str) -> Outcome:
        if g.urgent or g.distress:  # the urgent fallback carries the emergency guidance
            reply = self.replies.fallback_for(g.urgent, language, distress=g.distress)
            return self._fixed(reply, g.safety_floor, trace, "no_hits", reason)
        return self._fixed(self.replies.get("no_hits", language), g.safety_floor, trace, "no_hits", reason)

    def _fallback(self, g: GuardrailDecision, trace: Trace, reason: str, language: str) -> Outcome:
        reply = self.replies.fallback_for(g.urgent, language, distress=g.distress)
        return self._fixed(reply, g.safety_floor, trace, "fallback", reason)

    # --- stages ---------------------------------------------------------------------------------

    async def _answer(self, req: ChatRequest, trace: Trace, deadline: Deadline) -> Outcome:
        s = self.settings
        history = [h.model_dump() for h in req.history]
        lang = req.language

        with _Timer(trace, "guardrail"):
            g = await run_guardrail(
                req.message, history, llm=self.llm, settings=s, timeout_s=deadline.budget(s.guardrail_budget_s)
            )
        trace.guardrail = {
            "route": g.route,
            "urgent": list(g.urgent),
            "rules_urgency": g.rules_urgency,
            "safety_floor": g.safety_floor,
            "reason_code": g.reason_code,
            "classifier_ok": g.classifier_ok,
            "search_query": g.search_query,
            # Dev trace only (app/logging.py never copies these):
            "rules_pattern": g.rules_pattern,
            # Every rule with its example, so the presentation shows what the rules look for.
            "rules_catalog": default_rules().catalog(),
            "classifier_output": g.classifier_output,
            "model": g.usage.get("model"),
            "ms": g.elapsed_ms,
        }
        if g.usage:
            trace.usage.append({"stage": "classifier", **g.usage})
        if g.fixed_reply:
            return self._fixed(self.replies.get(g.fixed_reply, lang), g.safety_floor, trace, "fixed_reply", g.route)

        with _Timer(trace, "retrieval"):
            try:
                async with asyncio.timeout(deadline.budget(s.retrieval_budget_s)):
                    r = await self.retriever(g.search_query, req.profile)
            except Exception as exc:  # noqa: BLE001 - DB down, embedding error, timeout
                trace.error_kind = type(exc).__name__
                return self._fallback(g, trace, "retrieval_error", lang)
        trace.retrieval = {
            "best_similarity": round(r.best_similarity, 3),
            "weak": r.weak,
            "hits": [
                {"id": h.id, "score": round(h.score, 4), "similarity": round(h.similarity, 3), "ranks": h.ranks}
                for h in r.hits[:8]
            ],
            "context": [
                {
                    "id": c.id,
                    "chunks": [ch.id for ch in c.chunks],
                    "expanded": c.expanded,
                    # Dev trace only: what the model reads as S1…Sn.
                    "title": c.title,
                    "document": c.document_title,
                    "chars": c.chars,
                    "text": c.markdown(),
                }
                for c in r.context
            ],
            "substances": {"strong": r.substances.strong, "slang": r.substances.weak},
        }
        if r.weak or not r.context:
            return self._no_hits(g, trace, "weak_retrieval" if r.weak else "empty_context", lang)

        attention = g.safety_floor == "attention"
        feedback: list[str] | None = None
        for attempt in (1, 2):
            started = time.monotonic()
            with _Timer(trace, "generation"):
                try:
                    draft = await generate(
                        llm=self.llm,
                        spec=s.model_spec("generation"),
                        timeout_s=deadline.budget(s.generation_budget_s),
                        profile=req.profile,
                        message=req.message,
                        search_query=g.search_query,
                        history=history,
                        context=r.context,
                        urgent=g.urgent,
                        attention=attention,
                        feedback=feedback,
                        language=lang,
                    )
                except LLMError as exc:
                    trace.error_kind = str(exc)
                    return self._fallback(g, trace, "generation_error", lang)
            trace.generation.append(
                {
                    **_draft_trace(draft),
                    # Dev trace only: the draft, the problems it was asked to fix, the prompt.
                    "attempt": attempt,
                    "content": draft.content,
                    "feedback": feedback or [],
                    "prompt": draft.prompt,
                    "ms": int((time.monotonic() - started) * 1000),
                }
            )
            trace.usage.append({"stage": "generation", "model": draft.model, "tokens": [draft.input_tokens, draft.output_tokens]})
            if draft.coverage == "none":
                return self._no_hits(g, trace, "not_in_material", lang)

            with _Timer(trace, "check"), _stamp_ms(trace.check, attempt):
                code = run_code_checks(
                    draft.content,
                    draft.source_ids,
                    n_sources=len(r.context),
                    coverage=draft.coverage,
                    urgent=g.urgent,
                    level=raise_level(g.safety_floor, draft.safety_level),
                    replies=self.replies,
                    language=lang,
                )
                entry: dict = {"attempt": attempt, "repairs": code.repairs, "code_failures": code.failures}
                if code.repairs:
                    entry["repaired_content"] = code.content  # dev trace only
                trace.check.append(entry)
                if code.ok:
                    try:
                        verdict = await judge(
                            llm=self.llm,
                            spec=s.model_spec("judge"),
                            timeout_s=deadline.budget(s.check_budget_s),
                            profile=req.profile,
                            message=req.message,
                            answer=code.content,
                            context=r.context,
                            language=lang,
                        )
                    except LLMError as exc:
                        # Fail closed: nothing runs after the check.
                        trace.error_kind = str(exc)
                        entry["judge"] = "error"
                        return self._fallback(g, trace, "check_error", lang)
                    trace.usage.append({"stage": "judge", "model": verdict.model, "tokens": list(verdict.tokens)})
                    entry.update(
                        model=verdict.model,  # dev trace: which model judged this attempt
                        judge="pass" if verdict.passed else "fail",
                        rules=verdict.rules,
                        claims=verdict.n_claims,
                        raise_to=verdict.raise_to,
                        detail=debug_view(verdict),
                    )
                    if verdict.passed:
                        draft.content, draft.source_ids = code.content, code.source_ids
                        return self._respond(draft, g, r, trace, extra_level=verdict.raise_to)
                    feedback = verdict.feedback()
                else:
                    feedback = code.feedback()

            if attempt == 1 and deadline.remaining() >= s.regenerate_min_left_s:
                continue
            reason = "check_failed" if attempt == 2 else "no_time_to_regenerate"
            return self._fallback(g, trace, reason, lang)
        raise AssertionError("unreachable")

    def _respond(
        self, draft: Draft, g: GuardrailDecision, r: Retrieval, trace: Trace, *, extra_level: str = "normal"
    ) -> Outcome:
        citations, reviewed_at = build_citations(draft.source_ids, r.context)
        trace.path = "answer"
        return Outcome(
            ChatResponse(
                message_id=new_message_id(),
                content=draft.content,
                citations=citations,
                safety_level=raise_level(g.safety_floor, draft.safety_level, extra_level),
                reviewed_at=reviewed_at,
            ),
            trace,
        )


def _draft_trace(d: Draft) -> dict:
    return {
        "model": d.model,
        "safety_level": d.safety_level,
        "source_ids": d.source_ids,
        "coverage": d.coverage,
        "tokens": [d.input_tokens, d.output_tokens],
    }


class DbRetriever:
    """Production retriever: a pooled connection + retrieve()."""

    def __init__(self, pool, llm: LLMClient, settings: Settings):
        self.pool, self.llm, self.settings = pool, llm, settings

    async def __call__(self, question: str, profile: str) -> Retrieval:
        from app.pipeline.retrieval.retrieve import retrieve

        async with self.pool.connection(timeout=self.settings.db_connect_timeout_s) as conn:
            return await retrieve(question, profile, conn=conn, llm=self.llm, settings=self.settings)
