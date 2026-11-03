"""Request log and dev debug trace: the log carries no text the person wrote or anything that
identifies them; the debug trace only exists with APP_ENV=dev."""

import json
from datetime import date

from fastapi.testclient import TestClient

from app.llm.fake_client import FakeLLMClient
from app.main import create_app
from app.settings import Settings
from tests.pipeline_helpers import FakeRetriever, classification, draft, retrieval, section, verdict

SECRET_MESSAGE = "meu nome é Fulano e misturei álcool com GHB"
SECRET_HISTORY = "moro na rua X número 10"
SECRET_ANSWER = "Resposta única 7f3a sobre a mistura."
SECRET_QUERY = "consulta reescrita 9c1b"


def app_with(tmp_path, env="dev", judge=None):
    settings = Settings(
        _env_file=None, app_env=env, log_file=str(tmp_path / "requests.jsonl"),
        database_url="postgresql://x:x@127.0.0.1:1/x", db_connect_timeout_s=0.5,
    )
    llm = FakeLLMClient(
        scripts={
            "classifier": [classification(query=SECRET_QUERY)],
            "generation": [draft(content=SECRET_ANSWER)],
            "judge": judge or [verdict(violations=["diagnosis"]), verdict()],
        }
    )
    return create_app(settings, llm=llm, retriever=FakeRetriever(retrieval(section(reviewed=date(2026, 8, 1))))), settings


def post(app):
    body = {
        "conversationId": "conv_secret_42",
        "message": SECRET_MESSAGE,
        "profile": "user",
        "history": [{"role": "user", "content": SECRET_HISTORY}, {"role": "assistant", "content": "ok"}],
    }
    with TestClient(app) as c:
        return c.post("/api/v1/chat", json=body, headers={"User-Agent": "UA-secret"})


def test_log_line_has_only_operational_fields(tmp_path):
    app, settings = app_with(tmp_path)
    res = post(app)
    assert res.status_code == 200
    raw = (tmp_path / "requests.jsonl").read_text()
    for secret in [SECRET_MESSAGE, "Fulano", SECRET_HISTORY, SECRET_ANSWER, SECRET_QUERY, "conv_secret_42", "UA-secret", "testclient", "frase ruim"]:
        assert secret not in raw, secret
    rec = json.loads(raw)
    assert rec["request_id"] != res.json()["messageId"].removeprefix("msg_")
    assert rec["path"] == "answer" and rec["profile"] == "user" and rec["safety_level"] in ("attention", "urgent")
    assert rec["check"][0]["rules"] == ["diagnosis"] and rec["check"][1]["judge"] == "pass"
    assert rec["citations"] == ["interacoes/alcool-ghb"] and "generation" in rec["stages_ms"]


def test_debug_trace_only_in_dev(tmp_path):
    dev, _ = app_with(tmp_path, "dev")
    body = post(dev).json()
    assert body["debug"]["path"] == "answer"
    assert body["debug"]["guardrail"]["search_query"] == SECRET_QUERY
    assert body["debug"]["check"][0]["detail"]["violations"][0]["quote"] == "frase ruim"

    prod, _ = app_with(tmp_path / "p", "prod")
    assert "debug" not in post(prod).json()


def test_log_disabled_writes_nothing(tmp_path):
    app, settings = app_with(tmp_path)
    app.state.settings = settings.model_copy(update={"log_file": None})
    post(app)
    assert not (tmp_path / "requests.jsonl").exists()
