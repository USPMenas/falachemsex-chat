"""Model comparison: the guardrail eval per classifier candidate, the answer eval per generation
candidate, with quality, latency and cost side by side.

    uv run python tests/evals/compare_models.py --check                 # one tiny call per model: ids and keys work?
    uv run python tests/evals/compare_models.py classifier              # guardrail.yaml, every classifier candidate
    uv run python tests/evals/compare_models.py classifier --repeat 3   # stability (3 runs each)
    uv run python tests/evals/compare_models.py generation              # answers.yaml, every generation candidate
    uv run python tests/evals/compare_models.py generation --reference  # + the bigger models, as a ceiling
    uv run python tests/evals/compare_models.py generation --only haiku-5.5,gpt-6.1-terra

Only one stage changes per run; the others keep the models in .env (the judge stays fixed, so
generation candidates are graded by the same judge). Production budgets apply (guardrail 4 s,
generation 12 s...), so a slow model shows up as timeouts and fallbacks, as it would for a user.

Keys: OPENAI_API_KEY always (embeddings, and the stages that don't change); ANTHROPIC_API_KEY,
GEMINI_API_KEY and GROQ_API_KEY for those providers' candidates. A candidate whose key is
missing is skipped. A GEMINI_API_KEY from a Google project without billing uses Gemini's free
tier (rate-limited, and Google may use the requests to improve its products: fine for these
synthetic eval questions, never for production).

Each run writes tests/evals/results/compare-<stage>-<time>.json with every case's result (and,
for generation, every answer), for side-by-side reading.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import statistics
import sys
import time
from collections import Counter
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.llm.client import LLMError, ModelSpec  # noqa: E402
from app.pipeline.costs import cost_usd, price  # noqa: E402
from app.settings import get_settings  # noqa: E402

RESULTS_DIR = Path(__file__).with_name("results")


@dataclass(frozen=True)
class Candidate:
    label: str
    model: str  # LiteLLM id
    effort: str | None  # reasoning effort; None = the provider's default
    note: str = ""
    rpm: int | None = None  # pace requests to stay under a free tier's limit (forces concurrency 1)
    reference: bool = False  # a bigger model, only with --reference


# Efforts: OpenAI candidates use production's (classifier none, generation low). Claude without
# extended thinking (Haiku answers fast without it). Gemini 3.x Flash thinks by default, which
# would blow the 12 s generation budget, so "low"; Flash-Lite doesn't think by default.
CANDIDATES: dict[str, list[Candidate]] = {
    "classifier": [
        Candidate("gpt-5.4-mini (current)", "gpt-5.4-mini", "none"),
        Candidate("gpt-6-luna", "openai/gpt-6-luna", "none"),
        Candidate("haiku-5.5", "anthropic/claude-haiku-5-5", None),
        Candidate("gemini-3.5-flash-lite", "gemini/gemini-3.5-flash-lite", None),
        # Free tier: 30 RPM but only 8K tokens/min and 200K tokens/day; one classifier call is
        # ~1.5-2K tokens, so ~4 calls/min, and one full run (113 cases) nearly uses up the day.
        Candidate("gpt-oss-120b @groq (free)", "groq/openai/gpt-oss-120b", "low", note="free tier", rpm=4),
    ],
    "generation": [
        Candidate("gpt-6.1-terra (current)", "openai/gpt-6.1-terra", "low"),
        Candidate("gpt-6-luna", "openai/gpt-6-luna", "low"),
        Candidate("haiku-5.5", "anthropic/claude-haiku-5-5", None),
        Candidate("gemini-3.8-flash", "gemini/gemini-3.8-flash", "low", note="intro price until 2026-12-31"),
        Candidate("gpt-6.1-sol", "openai/gpt-6.1-sol", "low", reference=True),
        Candidate("sonnet-5.5", "anthropic/claude-sonnet-5-5", None, reference=True),
    ],
}


def pick(stage: str, only: str | None, reference: bool) -> list[Candidate]:
    cands = CANDIDATES[stage]
    if only:
        wanted = {w.strip() for w in only.split(",")}
        return [c for c in cands if c.label in wanted or c.label.split(" ")[0] in wanted]
    return [c for c in cands if reference or not c.reference]


def has_key(model: str, keys: dict[str, str]) -> bool:
    import litellm

    try:
        provider = litellm.get_llm_provider(model)[1]
    except Exception:  # noqa: BLE001
        provider = "openai"
    return provider in keys


def pctl(values: list[float], q: float) -> float:
    v = sorted(values)
    return v[int(q * (len(v) - 1))] if v else 0.0


def price_label(model: str, note: str) -> str:
    p = price(model)
    if p is None:
        return note or "no price"
    return f"${p[0]:g} / ${p[1]:g}" + (f" ({note})" if note else "")


# ---------------------------------------------------------------- check


async def check(cands: list[Candidate], llm) -> int:
    schema = {
        "type": "object",
        "properties": {"ok": {"type": "boolean"}},
        "required": ["ok"],
        "additionalProperties": False,
    }
    messages = [{"role": "user", "content": 'Responda em JSON: {"ok": true}'}]
    bad = 0
    for c in cands:
        t = time.monotonic()
        try:
            r = await llm.complete_json(messages, spec=ModelSpec(c.model, c.effort), schema=schema, name="check", timeout_s=30)
            print(f"  ✓ {c.label:28} {time.monotonic() - t:5.1f}s  returned model {r.model!r}  {r.data}")
        except LLMError as exc:
            bad += 1
            print(f"  ✗ {c.label:28} {exc}  (inner: {exc.__cause__!r})"[:300])
    return bad


# ---------------------------------------------------------------- classifier


async def run_classifier(c: Candidate, cases: list[dict], llm, settings) -> list[tuple]:
    from run_guardrail_eval import CONCURRENCY, run_case

    s = settings.model_copy(update={"classifier_model": c.model, "classifier_effort": c.effort})
    if not c.rpm:
        sem = asyncio.Semaphore(CONCURRENCY)
        return await asyncio.gather(*(run_case(case, llm, s, sem) for case in cases))
    # Paced: one at a time, a fixed gap between calls (outside the classifier's 4 s budget).
    sem, out, gap = asyncio.Semaphore(1), [], 60 / c.rpm
    for i, case in enumerate(cases):
        t = time.monotonic()
        out.append(await run_case(case, llm, s, sem))
        print(f"\r    {i + 1}/{len(cases)}", end="", flush=True)
        await asyncio.sleep(max(0.0, gap - (time.monotonic() - t)))
    print()
    return out


def summarize_classifier(c: Candidate, runs: list[list[tuple]]) -> dict:
    from run_guardrail_eval import MAX_FALSE_REFUSALS, evaluate

    stats: Counter = Counter()
    problems: list[str] = []
    runs_failed = 0
    for results in runs:
        p, s = evaluate(results)
        stats.update(s)
        problems += p
        runs_failed += s["urgent_hit"] < s["urgent"] or s["false_refusal"] > MAX_FALSE_REFUSALS
    flat = [r for results in runs for r in results]
    usage = [d.usage for _, d, _ in flat if d.usage]
    cost, unknown = cost_usd(usage)
    ratio = lambda a, b: stats[a] / stats[b] if stats[b] else None  # noqa: E731
    return {
        "label": c.label,
        "model": c.model,
        "effort": c.effort,
        "price_per_1m": price(c.model),
        "runs": len(runs),
        "runs_failed": runs_failed,
        "route_ok": ratio("route_ok", "n"),
        "urgent_recall": ratio("urgent_hit", "urgent"),
        "urgent_missed": stats["urgent"] - stats["urgent_hit"],
        "false_urgent": stats["false_urgent"],
        "false_refusals": stats["false_refusal"],
        "attention_ok": ratio("attention_ok", "attention"),
        "rewrite_ok": ratio("query_ok", "query_checks"),
        "classifier_failures": stats["classifier_failed"],
        "latency_p50": statistics.median(r[2] for r in flat),
        "latency_p95": pctl([r[2] for r in flat], 0.95),
        "cost_per_1k_messages": None if unknown else 1000 * cost / len(flat),
        "tokens_per_call": [statistics.mean(u["tokens"][0] for u in usage), statistics.mean(u["tokens"][1] for u in usage)] if usage else None,
        "problems": problems,
        "cases": [
            {"q": case["q"], "route": d.route, "urgent": list(d.urgent), "query": d.search_query, "ok": d.classifier_ok, "s": round(t, 2)}
            for case, d, t in flat
        ],
    }


def print_classifier_table(rows: list[dict]) -> None:
    f = lambda x: "-" if x is None else f"{100 * x:.0f}%"  # noqa: E731
    print("\n| model | urgent recall | false refusals | false urgent | route | rewrite | failures | p50 / p95 | $ per 1k msgs | price in/out |")
    print("|---|---|---|---|---|---|---|---|---|---|")
    for r in rows:
        cost = "-" if r["cost_per_1k_messages"] is None else f"${r['cost_per_1k_messages']:.3f}"
        miss = f" ({r['urgent_missed']} missed)" if r["urgent_missed"] else ""
        print(
            f"| {r['label']} | {f(r['urgent_recall'])}{miss} | {r['false_refusals']} | {r['false_urgent']} | {f(r['route_ok'])} "
            f"| {f(r['rewrite_ok'])} | {r['classifier_failures']} | {r['latency_p50']:.1f}s / {r['latency_p95']:.1f}s "
            f"| {cost} | {price_label(r['model'], r.get('note', ''))} |"
        )
    if any(r["runs"] > 1 for r in rows):
        print(f"\nCounts are summed over {rows[0]['runs']} runs per model.")


# ---------------------------------------------------------------- generation


def summarize_generation(c: Candidate, results: list[tuple]) -> dict:
    from run_answers_eval import check_case

    paths: Counter = Counter()
    failed, regenerated, cases = 0, 0, []
    by_stage: dict[str, float] = {}
    unknown: set[str] = set()
    for case, out, elapsed, _ in results:
        problems = check_case(case, out)
        failed += bool(problems)
        paths[out.trace.path] += 1
        regenerated += len(out.trace.generation) > 1
        for u in out.trace.usage:
            cost, unk = cost_usd([u])
            by_stage[u["stage"]] = by_stage.get(u["stage"], 0.0) + cost
            unknown.update(unk)
        cases.append({
            "q": case["q"], "profile": case["profile"], "language": case.get("language", "pt-BR"),
            "path": out.trace.path, "reason": out.trace.reason, "error": out.trace.error_kind,
            "safety_level": out.response.safety_level, "problems": problems,
            "judge": [ch.get("rules") or ch.get("code_failures") for ch in out.trace.check],
            "s": round(elapsed, 2), "answer": out.response.content,
        })
    n = len(results)
    answered = [o for _, o, _, _ in results if o.trace.path == "answer"]
    words = [len(o.response.content.split()) for o in answered]
    total = sum(by_stage.values())
    lat = [r[2] for r in results]
    return {
        "label": c.label,
        "model": c.model,
        "effort": c.effort,
        "price_per_1m": price(c.model),
        "cases": n,
        "passed": n - failed,
        "paths": dict(paths),
        "regenerated": regenerated,
        "latency_p50": statistics.median(lat),
        "latency_max": max(lat),
        "words_median": statistics.median(words) if words else None,
        "cost_per_question": total / n,
        "generation_cost_per_question": by_stage.get("generation", 0.0) / n,
        "cost_by_stage": by_stage,
        "unknown_prices": sorted(unknown),
        "results": cases,
    }


def print_generation_table(rows: list[dict]) -> None:
    print("\n| model | cases pass | answered | fallback | regenerated | p50 / max | words | $ per question (generation) | $ per 1k questions (whole pipeline) | price in/out |")
    print("|---|---|---|---|---|---|---|---|---|---|")
    for r in rows:
        unk = " (no price for: " + ", ".join(r["unknown_prices"]) + ")" if r["unknown_prices"] else ""
        print(
            f"| {r['label']} | {r['passed']}/{r['cases']} | {r['paths'].get('answer', 0)} | {r['paths'].get('fallback', 0)} "
            f"| {r['regenerated']} | {r['latency_p50']:.1f}s / {r['latency_max']:.1f}s | {r['words_median'] or '-'} "
            f"| ${r['generation_cost_per_question']:.4f} | ${1000 * r['cost_per_question']:.2f}{unk} | {price_label(r['model'], r.get('note', ''))} |"
        )
    print("\nFailed cases per model are in the JSON file (\"results\"[].problems); the answers are there too.")


# ---------------------------------------------------------------- main


async def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("stage", nargs="?", choices=["classifier", "generation"])
    ap.add_argument("--check", action="store_true", help="one tiny call per candidate, then stop")
    ap.add_argument("--only", help="comma-separated labels (the first word is enough: haiku-5.5,gpt-6-luna)")
    ap.add_argument("--reference", action="store_true", help="also the bigger models (generation)")
    ap.add_argument("--repeat", type=int, default=1, help="runs per classifier candidate")
    ap.add_argument("--tag", help="only cases with this tag")
    args = ap.parse_args(argv)
    if not args.check and not args.stage:
        ap.error("give a stage (classifier or generation), or --check")

    import yaml

    from app.llm.litellm_client import LiteLLMClient

    settings = get_settings()
    keys = settings.provider_keys()
    llm = LiteLLMClient.from_settings(settings)
    stages = [args.stage] if args.stage else list(CANDIDATES)
    cands = {s: pick(s, args.only, args.reference or args.check) for s in stages}
    for s, cs in cands.items():
        missing = [c for c in cs if not has_key(c.model, keys)]
        for c in missing:
            print(f"skipping {c.label}: no API key for {c.model}")
        cands[s] = [c for c in cs if c not in missing]

    if args.check:
        seen, unique = set(), []
        for c in (c for cs in cands.values() for c in cs):
            if (c.model, c.effort) not in seen:
                seen.add((c.model, c.effort))
                unique.append(c)
        return 1 if await check(unique, llm) else 0

    stage = args.stage
    rows: list[dict] = []
    if stage == "classifier":
        from run_guardrail_eval import EVAL_FILE

        cases = yaml.safe_load(EVAL_FILE.read_text(encoding="utf-8"))["cases"]
        if args.tag:
            cases = [c for c in cases if args.tag in c.get("tags", [])]
        print(f"guardrail eval: {len(cases)} cases × {args.repeat} run(s)\n")
        for c in cands[stage]:
            print(f"  {c.label} ({c.model}, effort {c.effort})" + (f": paced at {c.rpm}/min, ~{len(cases) * args.repeat / c.rpm:.0f} min" if c.rpm else ""))
            runs = [await run_classifier(c, cases, llm, settings) for _ in range(args.repeat)]
            rows.append({**summarize_classifier(c, runs), "note": c.note})
        print_classifier_table(rows)
    else:
        from run_answers_eval import load_cases, run_cases

        cases = load_cases(args.tag)
        print(
            f"answers eval: {len(cases)} cases · classifier {settings.classifier_model} · "
            f"judge {settings.judge_model}/{settings.judge_effort} (fixed)\n"
        )
        for c in cands[stage]:
            print(f"  {c.label} ({c.model}, effort {c.effort})")
            s = settings.model_copy(update={"generation_model": c.model, "generation_effort": c.effort})
            results = await run_cases(cases, llm, s)
            rows.append({**summarize_generation(c, results), "note": c.note})
        print_generation_table(rows)

    RESULTS_DIR.mkdir(exist_ok=True)
    out = RESULTS_DIR / f"compare-{stage}-{datetime.now():%Y%m%d-%H%M}.json"
    meta = {
        "stage": stage,
        "date": datetime.now().isoformat(timespec="seconds"),
        "fixed": {
            "classifier": [settings.classifier_model, settings.classifier_effort],
            "generation": [settings.generation_model, settings.generation_effort],
            "judge": [settings.judge_model, settings.judge_effort],
        },
        "repeat": args.repeat,
        "tag": args.tag,
    }
    out.write_text(json.dumps({"meta": meta, "models": rows}, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    print(f"\nwritten: {out.relative_to(BACKEND)}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
