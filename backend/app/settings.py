from functools import lru_cache
from typing import Literal

from pydantic import SecretStr

from app.llm.client import ModelSpec
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["dev", "prod"] = "dev"
    database_url: str = "postgresql://falachemsex:falachemsex@localhost:5432/falachemsex"
    db_connect_timeout_s: float = 3.0
    cors_origins: list[str] = ["http://localhost:5173"]

    # Model provider keys, server side only. Passed to LiteLLM explicitly (not read from os.environ).
    # OpenAI is required (embeddings); the others only for models of that provider (model comparisons).
    openai_api_key: SecretStr | None = None
    anthropic_api_key: SecretStr | None = None
    gemini_api_key: SecretStr | None = None
    groq_api_key: SecretStr | None = None

    embedding_model: str = "text-embedding-3-large"
    # None = the model's full size (3072 for text-embedding-3-large).
    embedding_dimensions: int | None = None

    # Models per stage (any LiteLLM model id). Effort applies to reasoning models only.
    # Models newer than the pinned LiteLLM's model map need the "openai/" prefix (gpt-6.x).
    # Chosen by the model comparison of 2026-12-06 (docs/MODEL_COMPARISON.md).
    classifier_model: str = "openai/gpt-6-luna"
    classifier_effort: str | None = "none"
    generation_model: str = "openai/gpt-6-luna"
    generation_effort: str | None = "low"
    judge_model: str = "gpt-5.4-mini"
    judge_effort: str | None = "low"

    # The whole pipeline must answer before the frontend gives up (45 s).
    deadline_s: float = 35.0
    # Per-stage budgets (s); each is also capped by what is left of the deadline.
    guardrail_budget_s: float = 4.0
    retrieval_budget_s: float = 2.0
    generation_budget_s: float = 12.0
    # 8 s, not 6: judging an answer in another language than the excerpts (a translation) takes
    # longer, and at 6 s one English answer in four timed out into the fallback.
    check_budget_s: float = 8.0
    # Regenerate after a failed check only if at least this much of the deadline is left.
    regenerate_min_left_s: float = 18.0

    max_body_bytes: int = 64 * 1024

    # One JSON line per request, allowlisted fields only (app/logging.py). Empty = off.
    log_file: str | None = "logs/requests.jsonl"

    def provider_keys(self) -> dict[str, str]:
        """API key per LiteLLM provider name, for the keys that are set."""
        keys = {
            "openai": self.openai_api_key,
            "anthropic": self.anthropic_api_key,
            "gemini": self.gemini_api_key,
            "groq": self.groq_api_key,
        }
        return {p: k.get_secret_value() for p, k in keys.items() if k}

    def model_spec(self, stage: Literal["classifier", "generation", "judge"]) -> ModelSpec:
        return ModelSpec(model=getattr(self, f"{stage}_model"), reasoning_effort=getattr(self, f"{stage}_effort") or None)


@lru_cache
def get_settings() -> Settings:
    return Settings()
