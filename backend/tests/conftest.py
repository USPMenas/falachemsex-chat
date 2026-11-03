import pytest
from fastapi.testclient import TestClient

from app.llm.fake_client import FakeLLMClient
from app.main import create_app
from app.settings import Settings


@pytest.fixture
def settings() -> Settings:
    # Port 1 is never listening: tests run without Postgres.
    return Settings(
        _env_file=None,
        database_url="postgresql://x:x@127.0.0.1:1/x",
        db_connect_timeout_s=0.5,
        log_file=None,
    )


CHITCHAT = {"route": "chitchat", "urgency": "none", "attention": False, "search_query": "oi", "reason_code": "greeting_thanks"}


@pytest.fixture
def client(settings: Settings):
    # API-level tests: the classifier routes everything to the chitchat reply (no DB, no network).
    llm = FakeLLMClient(scripts={"classifier": [CHITCHAT]})
    with TestClient(create_app(settings, llm=llm)) as c:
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
