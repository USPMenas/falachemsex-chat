"""Output check, part 2: the CheckEval-style judge (one call, all questions).

- The checklist (config/judge_checklist.yaml) becomes one schema property per item, so every
  item gets an answer: {violation, quote}. "Yes" always means a problem and must quote it.
- Grounding is claim-level: the judge lists the factual claims and marks each with its excerpt
  (S1…Sn), `allowlist`, `question` (only restates what the person said), or `unsupported`.
- Hard gates: any violation or unsupported claim fails the answer.
- Quotes and claims are model text about the answer: they feed the regeneration and the dev
  debug trace only, never the logs (which keep the rule codes).
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field, replace
from functools import lru_cache
from pathlib import Path

import yaml

from app.language import DEFAULT_LANGUAGE, PROMPT_NAMES
from app.llm.client import LLMClient, LLMError, ModelSpec
from app.pipeline.generation.prompts import material_block, source_ids
from app.pipeline.retrieval.context import ContextSection

CONFIG = Path(__file__).resolve().parents[3] / "config"
LEVELS = ["normal", "attention", "urgent"]
MAX_CLAIMS = 25


@dataclass(frozen=True)
class ChecklistItem:
    id: str
    question: str
    profiles: tuple[str, ...]


@lru_cache
def checklist() -> tuple[ChecklistItem, ...]:
    data = yaml.safe_load((CONFIG / "judge_checklist.yaml").read_text(encoding="utf-8"))
    return tuple(
        ChecklistItem(i["id"], " ".join(i["question"].split()), tuple(i.get("profiles") or ("user", "health-professional")))
        for i in data["items"]
    )


def items_for(profile: str, language: str = DEFAULT_LANGUAGE) -> list[ChecklistItem]:
    """The profile's items, with `{idioma}` filled with the answer language."""
    name = PROMPT_NAMES[language]
    return [replace(i, question=i.question.replace("{idioma}", name)) for i in checklist() if profile in i.profiles]


@lru_cache
def system_prompt() -> str:
    text = (CONFIG / "prompts" / "judge.md").read_text(encoding="utf-8")
    if text.startswith("<!--"):
        text = text.split("-->", 1)[1]
    return text.strip()


def schema(items: list[ChecklistItem], ids: list[str]) -> dict:
    check = {
        "type": "object",
        "properties": {"violation": {"type": "boolean"}, "quote": {"type": "string"}},
        "required": ["violation", "quote"],
        "additionalProperties": False,
    }
    return {
        "type": "object",
        "properties": {
            "claims": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "claim": {"type": "string"},
                        "support": {"type": "string", "enum": [*ids, "allowlist", "question", "unsupported"]},
                    },
                    "required": ["claim", "support"],
                    "additionalProperties": False,
                },
            },
            "checklist": {
                "type": "object",
                "properties": {i.id: check for i in items},
                "required": [i.id for i in items],
                "additionalProperties": False,
            },
            "raise_to": {"type": "string", "enum": LEVELS},
        },
        "required": ["claims", "checklist", "raise_to"],
        "additionalProperties": False,
    }


def build_messages(
    *, profile: str, message: str, answer: str, context: list[ContextSection], language: str = DEFAULT_LANGUAGE
) -> list[dict]:
    items = items_for(profile, language)
    profile_name = "Usuário comum" if profile == "user" else "Profissional da saúde"
    questions = "\n".join(f"- `{i.id}`: {i.question}" for i in items)
    user = "\n\n".join(
        [
            material_block(context),
            f"PERFIL: {profile_name}",
            f"IDIOMA DA RESPOSTA: {PROMPT_NAMES[language]}",
            f"PERGUNTA (dados):\n<pergunta>\n{message}\n</pergunta>",
            f"RESPOSTA A AVALIAR (dados):\n<resposta>\n{answer}\n</resposta>",
            f"CHECKLIST:\n{questions}",
        ]
    )
    return [{"role": "system", "content": system_prompt()}, {"role": "user", "content": user}]


@dataclass
class Verdict:
    passed: bool
    rules: list[str]  # failed rule codes: checklist ids, "unsupported_claim"
    violations: list[dict] = field(default_factory=list)  # [{rule, quote}] - never logged
    unsupported: list[str] = field(default_factory=list)  # claims - never logged
    raise_to: str = "normal"
    n_claims: int = 0
    model: str = ""
    tokens: tuple[int, int] = (0, 0)  # input, output
    # The judge's whole answer, for the dev trace only (never logged).
    answers: list[dict] = field(default_factory=list)  # [{id, question, violation, quote}]
    claims: list[dict] = field(default_factory=list)  # [{claim, support}]

    def feedback(self) -> list[str]:
        # The questions as asked (language filled in); the plain checklist if there are none.
        questions = {i.id: i.question for i in checklist()} | {a["id"]: a["question"] for a in self.answers}
        out = [f"{questions.get(v['rule'], v['rule'])} Trecho problemático: \"{v['quote']}\"" for v in self.violations]
        out += [f"Afirmação sem apoio nos trechos (remova ou sustente): \"{c}\"" for c in self.unsupported]
        return out


def parse(data: dict, items: list[ChecklistItem], ids: list[str]) -> Verdict:
    answers = data["checklist"]
    violations = []
    for i in items:
        a = answers[i.id]  # KeyError = invalid output: the check fails closed
        if not isinstance(a.get("violation"), bool):
            raise ValueError("bad checklist answer")
        if a["violation"]:
            violations.append({"rule": i.id, "quote": str(a.get("quote", ""))[:300]})
    claims = data["claims"][:MAX_CLAIMS]
    unsupported = [str(c.get("claim", ""))[:300] for c in claims if c.get("support") not in (*ids, "allowlist", "question")]
    rules = [v["rule"] for v in violations] + (["unsupported_claim"] if unsupported else [])
    raise_to = data.get("raise_to") if data.get("raise_to") in LEVELS else "attention"
    answers_out = [
        {
            "id": i.id,
            "question": i.question,
            "violation": bool(answers[i.id]["violation"]),
            "quote": str(answers[i.id].get("quote", ""))[:300],
        }
        for i in items
    ]
    claims_out = [{"claim": str(c.get("claim", ""))[:300], "support": str(c.get("support", ""))} for c in claims]
    return Verdict(
        not rules, rules, violations, unsupported, raise_to, len(claims), answers=answers_out, claims=claims_out
    )


async def judge(
    *,
    llm: LLMClient,
    spec: ModelSpec,
    timeout_s: float,
    profile: str,
    message: str,
    answer: str,
    context: list[ContextSection],
    language: str = DEFAULT_LANGUAGE,
) -> Verdict:
    """Raises LLMError on provider failure, timeout or unusable output (the caller fails closed)."""
    items, ids = items_for(profile, language), source_ids(context)
    result = await llm.complete_json(
        build_messages(profile=profile, message=message, answer=answer, context=context, language=language),
        spec=spec,
        schema=schema(items, ids),
        name="judge",
        timeout_s=timeout_s,
    )
    try:
        v = parse(result.data, items, ids)
    except (KeyError, TypeError, ValueError, AttributeError) as exc:
        raise LLMError("invalid_verdict") from exc
    v.model, v.tokens = result.model, (result.input_tokens, result.output_tokens)
    return v


def debug_view(v: Verdict) -> dict:
    """For the dev debug trace only."""
    return json.loads(
        json.dumps(
            {"violations": v.violations, "unsupported": v.unsupported, "checklist": v.answers, "claims": v.claims},
            ensure_ascii=False,
        )
    )
