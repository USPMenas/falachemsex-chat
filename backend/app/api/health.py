from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

router = APIRouter()


@router.get("/api/v1/health")
async def health(request: Request) -> JSONResponse:
    settings = request.app.state.settings
    body: dict = {
        "status": "ok",
        "db": False,
        "chunks": None,
        "embeddingModel": settings.embedding_model,
    }
    try:
        async with request.app.state.pool.connection(timeout=settings.db_connect_timeout_s) as conn:
            cur = await conn.execute("SELECT count(*) FROM chunks")
            row = await cur.fetchone()
            body["db"] = True
            body["chunks"] = row[0] if row else 0
    except Exception as exc:  # noqa: BLE001 - any DB problem means "degraded"
        body["status"] = "degraded"
        body["dbError"] = type(exc).__name__
        return JSONResponse(body, status_code=503)
    return JSONResponse(body)
