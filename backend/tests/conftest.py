import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings


@pytest.fixture
def settings() -> Settings:
    # Port 1 is never listening: tests run without Postgres.
    return Settings(
        _env_file=None,
        database_url="postgresql://x:x@127.0.0.1:1/x",
        db_connect_timeout_s=0.5,
    )


@pytest.fixture
def client(settings: Settings):
    with TestClient(create_app(settings)) as c:
        yield c


def valid_body(**overrides):
    body = {
        "conversationId": "conv_123",
        "message": "Misturar álcool com GHB é perigoso?",
        "profile": "user",
        "history": [
            {"role": "user", "content": "oi"},
            {"role": "assistant", "content": "Olá!"},
        ],
    }
    body.update(overrides)
    return body
