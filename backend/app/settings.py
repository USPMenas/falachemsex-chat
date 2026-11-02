from functools import lru_cache
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["dev", "prod"] = "dev"
    database_url: str = "postgresql://falachemsex:falachemsex@localhost:5432/falachemsex"
    db_connect_timeout_s: float = 3.0
    cors_origins: list[str] = ["http://localhost:5173"]

    # Model provider key, server side only. Passed to LiteLLM explicitly (not read from os.environ).
    openai_api_key: SecretStr | None = None

    embedding_model: str = "text-embedding-3-large"
    # None = the model's full size (3072 for text-embedding-3-large).
    embedding_dimensions: int | None = None

    # The whole pipeline must answer before the frontend gives up (45 s).
    deadline_s: float = 35.0

    max_body_bytes: int = 64 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
