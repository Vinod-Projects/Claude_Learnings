"""Tests for app-level wiring: body size limit, CORS, 429 handler, lifespan sweeper."""

import asyncio
import json
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from slowapi.errors import RateLimitExceeded
from sqlalchemy.orm import Session, sessionmaker
from starlette.requests import Request
from starlette.types import Message, Receive, Scope, Send

from app import main, tasks
from app.main import app
from app.middleware import MAX_BODY_BYTES, BodySizeLimitMiddleware

LOGIN = "/api/v1/auth/login"
TOO_LARGE = {"detail": "Request body too large"}


# --------------------------------------------------------------------------- body size limit


def test_oversized_body_with_content_length_is_413(client: TestClient) -> None:
    res = client.post(
        LOGIN,
        content=b"x" * (MAX_BODY_BYTES + 1),
        headers={"Content-Type": "application/json"},
    )
    assert res.status_code == 413
    assert res.json() == TOO_LARGE


def test_body_at_limit_is_passed_to_the_app(client: TestClient) -> None:
    body = json.dumps({"email": "a@example.com", "password": "p" * 10, "pad": "x"}).encode()
    body = body[:-2] + b" " * (MAX_BODY_BYTES - len(body)) + body[-2:]
    assert len(body) == MAX_BODY_BYTES
    res = client.post(LOGIN, content=body, headers={"Content-Type": "application/json"})
    assert res.status_code == 401  # reached the endpoint


def _chunks(total: int, size: int = 8 * 1024) -> Iterator[bytes]:
    sent = 0
    while sent < total:
        n = min(size, total - sent)
        sent += n
        yield b"x" * n


def test_oversized_streamed_body_without_content_length_is_413(client: TestClient) -> None:
    res = client.post(
        LOGIN,
        content=_chunks(MAX_BODY_BYTES + 100),
        headers={"Content-Type": "application/json"},
    )
    assert res.status_code == 413
    assert res.json() == TOO_LARGE


def test_small_streamed_body_reaches_the_app(client: TestClient) -> None:
    payload = json.dumps({"email": "a@example.com", "password": "whatever1"}).encode()
    res = client.post(
        LOGIN,
        content=iter([payload[:10], payload[10:]]),
        headers={"Content-Type": "application/json"},
    )
    assert res.status_code == 401


async def _run_middleware(
    messages: list[Message], headers: list[tuple[bytes, bytes]], max_bytes: int = 10
) -> tuple[list[Message], list[Message]]:
    """Drive the middleware directly; return (messages the app received, messages sent)."""
    received_by_app: list[Message] = []
    sent: list[Message] = []
    queue = list(messages)

    async def receive() -> Message:
        return queue.pop(0)

    async def send(message: Message) -> None:
        sent.append(message)

    async def inner(scope: Scope, receive: Receive, send: Send) -> None:
        while True:
            message = await receive()
            received_by_app.append(message)
            if message["type"] != "http.request" or not message.get("more_body", False):
                break
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    scope: Scope = {"type": "http", "method": "POST", "path": "/", "headers": headers}
    await BodySizeLimitMiddleware(inner, max_bytes=max_bytes)(scope, receive, send)
    return received_by_app, sent


def test_middleware_replays_buffered_chunks() -> None:
    chunks: list[Message] = [
        {"type": "http.request", "body": b"abcd", "more_body": True},
        {"type": "http.request", "body": b"efgh", "more_body": False},
    ]
    received, sent = asyncio.run(_run_middleware(chunks, []))
    assert received == chunks
    assert sent[0]["status"] == 200


def test_middleware_counts_streamed_bytes() -> None:
    chunks: list[Message] = [
        {"type": "http.request", "body": b"abcdef", "more_body": True},
        {"type": "http.request", "body": b"ghijkl", "more_body": True},
    ]
    received, sent = asyncio.run(_run_middleware(chunks, []))
    assert received == []
    assert sent[0]["status"] == 413
    assert json.loads(sent[1]["body"]) == TOO_LARGE


def test_middleware_invalid_content_length_falls_back_to_counting() -> None:
    chunks: list[Message] = [{"type": "http.request", "body": b"x" * 11, "more_body": False}]
    for value in (b"abc", b"-1"):
        received, sent = asyncio.run(_run_middleware(chunks, [(b"content-length", value)]))
        assert received == []
        assert sent[0]["status"] == 413


def test_middleware_passes_disconnect_to_app() -> None:
    chunks: list[Message] = [{"type": "http.disconnect"}]
    received, _ = asyncio.run(_run_middleware(chunks, []))
    assert received == chunks


def test_middleware_replay_then_delegates_to_receive() -> None:
    """After the buffered body, further receive() calls go to the server (e.g. disconnect)."""
    queue: list[Message] = [
        {"type": "http.request", "body": b"hi", "more_body": False},
        {"type": "http.disconnect"},
    ]
    seen: list[Message] = []

    async def receive() -> Message:
        return queue.pop(0)

    async def send(_message: Message) -> None:
        return None

    async def inner(_scope: Scope, receive: Receive, _send: Send) -> None:
        seen.append(await receive())
        seen.append(await receive())

    scope: Scope = {"type": "http", "headers": []}
    asyncio.run(BodySizeLimitMiddleware(inner)(scope, receive, send))
    assert [m["type"] for m in seen] == ["http.request", "http.disconnect"]


def test_middleware_ignores_non_http_scopes() -> None:
    called: list[str] = []

    async def inner(scope: Scope, _receive: Receive, _send: Send) -> None:
        called.append(scope["type"])

    async def receive() -> Message:  # pragma: no cover - never called
        raise AssertionError

    async def send(_message: Message) -> None:  # pragma: no cover - never called
        raise AssertionError

    asyncio.run(BodySizeLimitMiddleware(inner)({"type": "lifespan"}, receive, send))
    assert called == ["lifespan"]


# --------------------------------------------------------------------------- CORS


def test_cors_preflight_allows_only_needed_methods_and_headers(client: TestClient) -> None:
    headers = {
        "Origin": "http://localhost:5173",
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": "authorization,content-type",
    }
    res = client.options("/api/v1/forms", headers=headers)
    assert res.status_code == 200
    assert res.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "access-control-allow-credentials" not in res.headers
    allowed_methods = {m.strip() for m in res.headers["access-control-allow-methods"].split(",")}
    assert allowed_methods == {"GET", "POST", "PUT", "DELETE", "OPTIONS"}

    bad_header = client.options(
        "/api/v1/forms", headers={**headers, "Access-Control-Request-Headers": "x-custom"}
    )
    assert bad_header.status_code == 400
    bad_method = client.options(
        "/api/v1/forms", headers={**headers, "Access-Control-Request-Method": "PATCH"}
    )
    assert bad_method.status_code == 400


def test_413_carries_cors_headers(client: TestClient) -> None:
    res = client.post(
        LOGIN,
        content=b"x" * (MAX_BODY_BYTES + 1),
        headers={"Origin": "http://localhost:5173", "Content-Type": "application/json"},
    )
    assert res.status_code == 413
    assert res.headers["access-control-allow-origin"] == "http://localhost:5173"


# --------------------------------------------------------------------------- 429 handler


def _request() -> Request:
    return Request({"type": "http", "method": "GET", "path": "/", "headers": []})


def test_rate_limit_handler_defaults_retry_after_without_limit() -> None:
    exc = RateLimitExceeded.__new__(RateLimitExceeded)
    exc.limit = None
    res = asyncio.run(main.rate_limit_exceeded_handler(_request(), exc))
    assert res.status_code == 429
    assert res.headers["Retry-After"] == "60"
    assert json.loads(bytes(res.body)) == {"detail": main.RATE_LIMITED_DETAIL}

    other = asyncio.run(main.rate_limit_exceeded_handler(_request(), RuntimeError()))
    assert other.headers["Retry-After"] == "60"


# --------------------------------------------------------------------------- lifespan


def test_lifespan_starts_and_cancels_the_sweeper(
    session_factory: sessionmaker[Session], monkeypatch: pytest.MonkeyPatch
) -> None:
    events: list[str] = []

    async def fake_periodic() -> None:
        events.append("started")
        try:
            await asyncio.sleep(3600)
        except asyncio.CancelledError:
            events.append("cancelled")
            raise

    monkeypatch.setattr(tasks, "periodic_stale_sweep", fake_periodic)
    with TestClient(app) as test_client:
        assert test_client.get("/health").status_code == 200
        assert events == ["started"]
    assert events == ["started", "cancelled"]


def test_lifespan_survives_startup_requeue_failure(
    session_factory: sessionmaker[Session],
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    def boom() -> int:
        raise RuntimeError("db unavailable")

    monkeypatch.setattr(tasks, "requeue_stale_pending", boom)
    with caplog.at_level("ERROR"), TestClient(app) as test_client:
        assert test_client.get("/health").status_code == 200
    assert "Failed to requeue stale pending sentiment analyses" in caplog.text
