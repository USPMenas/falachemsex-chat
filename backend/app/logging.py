"""Operational request log: one JSON line per /chat request, allowlisted fields only.

Never logged: message text, history, model output, the rewritten search query, judge quotes
and claims, conversationId, client IP, User-Agent. `request_id` is generated here and is not
the messageId the browser stores, so a log line can't be linked to a saved conversation.
"""

from __future__ import annotations

import json
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path

from app.api.schemas import ChatResponse
from app.pipeline.orchestrator import Trace

_lock = threading.Lock()


def request_record(
    trace: Trace, response: ChatResponse, *, profile: str, total_ms: int, language: str = "pt-BR"
) -> dict:
    g = trace.guardrail
    return {
        "ts": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
        "request_id": uuid.uuid4().hex,
        "profile": profile,
        "language": language,
        "route": g.get("route"),
        "reason_code": g.get("reason_code"),
        "urgent": g.get("urgent", []),
        "rules_urgency": g.get("rules_urgency"),
        "classifier_ok": g.get("classifier_ok"),
        "safety_level": response.safety_level,
        "path": trace.path,
        "reason": trace.reason or None,
        "hits": [[h["id"], h["score"], h["similarity"]] for h in trace.retrieval.get("hits", [])],
        "context": [c["id"] for c in trace.retrieval.get("context", [])],
        "best_similarity": trace.retrieval.get("best_similarity"),
        "generations": [
            {"model": d["model"], "tokens": d["tokens"], "coverage": d["coverage"], "safety_level": d["safety_level"]}
            for d in trace.generation
        ],
        "check": [
            {k: c.get(k) for k in ("attempt", "repairs", "code_failures", "judge", "rules", "claims", "raise_to")}
            for c in trace.check
        ],
        "citations": [c.id for c in response.citations],
        "usage": trace.usage,
        "stages_ms": trace.stages_ms,
        "total_ms": total_ms,
        "error_kind": trace.error_kind,
    }


def write(path: str | None, record: dict) -> None:
    if not path:
        return
    p = Path(path)
    line = json.dumps(record, ensure_ascii=False, separators=(",", ":")) + "\n"
    with _lock:
        p.parent.mkdir(parents=True, exist_ok=True)
        with p.open("a", encoding="utf-8") as f:
            f.write(line)
