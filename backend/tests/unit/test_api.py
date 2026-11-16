import json

import pytest

from tests.conftest import valid_body

CHAT = "/api/v1/chat"
INVALID = {"error": "invalid_request"}


def test_chat_returns_contract_shape(client):
    res = client.post(CHAT, json=valid_body())
    assert res.status_code == 200
    body = res.json()
    assert body["messageId"].startswith("msg_")
    assert body["content"]
    assert body["safetyLevel"] == "normal"
    assert body["citations"] == []
    assert "<" not in body["content"]  # Markdown, no HTML
    assert "reviewedAt" not in body  # omitted, not null
    assert "blocks" not in body


def test_message_ids_are_unique(client):
    ids = {client.post(CHAT, json=valid_body()).json()["messageId"] for _ in range(3)}
    assert len(ids) == 3


def test_health_profile_and_minimal_body(client):
    res = client.post(CHAT, json={"message": "oi", "profile": "health-professional"})
    assert res.status_code == 200


def test_unknown_fields_are_ignored(client):
    assert client.post(CHAT, json=valid_body(extra="x", blocks=[])).status_code == 200


@pytest.mark.parametrize(
    "overrides",
    [
        {"profile": "admin"},
        {"message": ""},
        {"message": "   \n "},
        {"message": "a" * 2001},
        {"history": [{"role": "user", "content": "x"}] * 11},
        {"history": [{"role": "system", "content": "x"}]},
        {"history": [{"role": "user", "content": "a" * 7000}] * 2},
        {"conversationId": "c" * 65},
        {"message": 123},
        {"language": "fr"},
    ],
    ids=[
        "bad-profile",
        "empty",
        "blank",
        "too-long",
        "history-items",
        "history-role",
        "history-chars",
        "conversation-id",
        "message-type",
        "bad-language",
    ],
)
def test_invalid_requests_get_generic_error(client, overrides):
    res = client.post(CHAT, json=valid_body(**overrides))
    assert res.status_code == 422
    assert res.json() == INVALID


def test_malformed_json(client):
    res = client.post(CHAT, content=b"{not json", headers={"Content-Type": "application/json"})
    assert res.status_code == 422
    assert res.json() == INVALID


def test_message_at_limit_is_accepted(client):
    assert client.post(CHAT, json=valid_body(message="a" * 2000)).status_code == 200


def test_body_over_64kb_is_rejected(client):
    body = json.dumps(valid_body(padding="x" * 70_000)).encode()
    res = client.post(CHAT, content=body, headers={"Content-Type": "application/json"})
    assert res.status_code == 413
    assert res.json() == INVALID


def test_chunked_body_over_64kb_is_rejected(client):
    def gen():
        yield b'{"message": "oi", "profile": "user", "padding": "'
        for _ in range(10):
            yield b"x" * 10_000
        yield b'"}'

    res = client.post(CHAT, content=gen(), headers={"Content-Type": "application/json"})
    assert res.status_code == 413
    assert res.json() == INVALID


def test_cors_allows_only_frontend_origin(client):
    ok = client.options(
        CHAT,
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST",
                 "Access-Control-Request-Headers": "content-type"},
    )
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"

    bad = client.options(
        CHAT,
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in bad.headers


def test_unknown_route_has_no_details(client):
    res = client.get("/api/v1/nope")
    assert res.status_code == 404
    assert res.json() == {"error": "not_found"}


def test_health_reports_db_down(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 503
    body = res.json()
    assert body["status"] == "degraded"
    assert body["db"] is False
    assert body["embeddingModel"] == "text-embedding-3-large"
