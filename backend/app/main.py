from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import chat, health
from app.api.errors import BodySizeLimitMiddleware, install_error_handlers
from app.db.pool import create_pool
from app.llm.client import LLMClient
from app.pipeline.orchestrator import DbRetriever, Pipeline, Retriever
from app.settings import Settings, get_settings


def create_app(
    settings: Settings | None = None, *, llm: LLMClient | None = None, retriever: Retriever | None = None
) -> FastAPI:
    """`llm` and `retriever` are injected by tests; by default LiteLLM and the database."""
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        pool = create_pool(settings)
        await pool.open(wait=False)
        app.state.pool = pool
        client = llm or _default_llm(settings)
        app.state.pipeline = Pipeline(
            llm=client, settings=settings, retriever=retriever or DbRetriever(pool, client, settings)
        )
        try:
            yield
        finally:
            await pool.close()

    is_dev = settings.app_env == "dev"
    app = FastAPI(
        title="FalaChemsex Chat API",
        lifespan=lifespan,
        docs_url="/docs" if is_dev else None,
        redoc_url=None,
        openapi_url="/openapi.json" if is_dev else None,
    )
    app.state.settings = settings

    app.add_middleware(BodySizeLimitMiddleware, max_bytes=settings.max_body_bytes)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "Accept"],
        allow_credentials=False,
    )
    install_error_handlers(app)
    app.include_router(health.router)
    app.include_router(chat.router)
    return app


def _default_llm(settings: Settings) -> LLMClient:
    from app.llm.litellm_client import LiteLLMClient

    key = settings.openai_api_key.get_secret_value() if settings.openai_api_key else None
    return LiteLLMClient(api_key=key)


app = create_app()
