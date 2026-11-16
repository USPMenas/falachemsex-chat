import logging
import time
from dataclasses import asdict

from fastapi import APIRouter, Request

from app import logging as request_log
from app.api.schemas import ChatRequest, ChatResponse

router = APIRouter()
log = logging.getLogger("app.chat")


@router.post(
    "/api/v1/chat",
    response_model=ChatResponse,
    response_model_by_alias=True,
    response_model_exclude_none=True,
)
async def chat(body: ChatRequest, request: Request) -> ChatResponse:
    settings = request.app.state.settings
    start = time.monotonic()
    outcome = await request.app.state.pipeline.answer(body)
    total_ms = int((time.monotonic() - start) * 1000)
    response = outcome.response
    try:
        request_log.write(
            settings.log_file, request_log.request_record(
                outcome.trace, response, profile=body.profile, language=body.language, total_ms=total_ms
            )
        )
    except OSError as exc:  # a full disk must not cost the person their answer
        log.error("request_log_failed", extra={"error_kind": type(exc).__name__})
    if settings.app_env == "dev":
        # Dev only, never logged: the whole trace (search query, hits, checklist answers, timings).
        response.debug = {
            **asdict(outcome.trace),
            "total_ms": total_ms,
            "question": body.message,
            "profile": body.profile,
            "language": body.language,
        }
    return response
