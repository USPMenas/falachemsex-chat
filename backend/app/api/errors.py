"""Generic error bodies. Nothing internal (validation details, stack traces) leaves the server."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

log = logging.getLogger("app.errors")

INVALID = {"error": "invalid_request"}
INTERNAL = {"error": "internal"}


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def _invalid(_: Request, __: RequestValidationError) -> JSONResponse:
        return JSONResponse(INVALID, status_code=422)

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        if exc.status_code >= 500:
            return JSONResponse(INTERNAL, status_code=exc.status_code)
        if exc.status_code == 404:
            return JSONResponse({"error": "not_found"}, status_code=404)
        if exc.status_code == 405:
            return JSONResponse({"error": "method_not_allowed"}, status_code=405)
        return JSONResponse(INVALID, status_code=exc.status_code)

    @app.exception_handler(Exception)
    async def _internal(_: Request, exc: Exception) -> JSONResponse:
        # Only the exception type: its message could contain user text.
        log.error("unhandled_error", extra={"error_kind": type(exc).__name__})
        return JSONResponse(INTERNAL, status_code=500)


class BodySizeLimitMiddleware:
    """Rejects bodies over `max_bytes`, by Content-Length or while streaming (chunked)."""

    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        for name, value in scope["headers"]:
            if name == b"content-length":
                try:
                    too_big = int(value) > self.max_bytes
                except ValueError:
                    too_big = True
                if too_big:
                    await self._reject(scope, receive, send)
                    return

        # Bodies are small (64 KB cap), so read them fully here and replay to the app.
        # Raising mid-stream instead would be turned into a 400 by FastAPI's body parser.
        chunks: list[bytes] = []
        received = 0
        more = True
        while more:
            message = await receive()
            if message["type"] != "http.request":  # client disconnected
                return
            body = message.get("body", b"")
            received += len(body)
            if received > self.max_bytes:
                await self._reject(scope, receive, send)
                return
            chunks.append(body)
            more = message.get("more_body", False)

        replayed = False

        async def replay() -> Message:
            nonlocal replayed
            if not replayed:
                replayed = True
                return {"type": "http.request", "body": b"".join(chunks), "more_body": False}
            return await receive()

        await self.app(scope, replay, send)

    @staticmethod
    async def _reject(scope: Scope, receive: Receive, send: Send) -> None:
        await JSONResponse(INVALID, status_code=413)(scope, receive, send)

