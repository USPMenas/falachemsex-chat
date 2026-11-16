"""Ask the real pipeline one question (database + real models) and print the answer and trace.

    uv run python tests/evals/ask.py "misturei G com bala, e agora?"
    uv run python tests/evals/ask.py "e com benzo?" --history "GHB com álcool é perigoso?"
    uv run python tests/evals/ask.py "..." --profile health-professional --json
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from dataclasses import asdict
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BACKEND))

from app.api.schemas import ChatRequest  # noqa: E402
from app.language import LANGUAGES  # noqa: E402
from app.settings import get_settings  # noqa: E402


async def ask(message: str, profile: str, history: list[dict], language: str = "pt-BR"):
    from psycopg_pool import AsyncConnectionPool

    from app.llm.litellm_client import LiteLLMClient
    from app.pipeline.orchestrator import DbRetriever, Pipeline

    settings = get_settings()
    key = settings.openai_api_key.get_secret_value() if settings.openai_api_key else None
    llm = LiteLLMClient(api_key=key)
    async with AsyncConnectionPool(settings.database_url, min_size=1, max_size=2, open=False) as pool:
        p = Pipeline(llm=llm, settings=settings, retriever=DbRetriever(pool, llm, settings))
        return await p.answer(ChatRequest(message=message, profile=profile, language=language, history=history))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("message")
    ap.add_argument("--profile", default="user", choices=["user", "health-professional"])
    ap.add_argument("--language", default="pt-BR", choices=list(LANGUAGES))
    ap.add_argument("--history", action="append", default=[], help="earlier user messages (assistant turns left empty)")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()
    history = []
    for h in args.history:
        history += [{"role": "user", "content": h}, {"role": "assistant", "content": "(resposta anterior)"}]
    out = asyncio.run(ask(args.message, args.profile, history, args.language))
    r = out.response
    if args.json:
        print(json.dumps({"response": r.model_dump(by_alias=True, exclude_none=True), "trace": asdict(out.trace)}, ensure_ascii=False, indent=2, default=str))
        return 0
    print(f"[{r.safety_level}] path={out.trace.path} reason={out.trace.reason or '-'} ms={out.trace.stages_ms}\n")
    print(r.content)
    print()
    for c in r.citations:
        print(f"  · {c.title} ({c.chunk_id})")
    for check in out.trace.check:
        print(f"  check: {check}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
