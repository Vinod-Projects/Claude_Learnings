"""Pure-ASGI middleware."""

import json

from starlette.types import ASGIApp, Message, Receive, Scope, Send

MAX_BODY_BYTES = 64 * 1024
BODY_TOO_LARGE_DETAIL = "Request body too large"


async def _send_413(send: Send) -> None:
    body = json.dumps({"detail": BODY_TOO_LARGE_DETAIL}).encode("utf-8")
    await send(
        {
            "type": "http.response.start",
            "status": 413,
            "headers": [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode("ascii")),
                (b"connection", b"close"),
            ],
        }
    )
    await send({"type": "http.response.body", "body": body})


def _content_length(scope: Scope) -> int | None:
    for name, value in scope.get("headers", []):
        if name == b"content-length":
            try:
                length = int(value)
            except ValueError:
                return None
            return length if length >= 0 else None
    return None


class BodySizeLimitMiddleware:
    """Reject HTTP request bodies larger than ``max_bytes`` with 413 ``{"detail": ...}``.

    With a valid ``Content-Length`` header the check happens before the app runs.
    Without one (e.g. chunked uploads) the body is buffered up to the limit and
    replayed to the app, so an oversized stream is rejected before the app sees it.
    """

    def __init__(self, app: ASGIApp, max_bytes: int = MAX_BODY_BYTES) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        declared = _content_length(scope)
        if declared is not None:
            if declared > self.max_bytes:
                await _send_413(send)
                return
            await self.app(scope, receive, send)
            return

        buffered: list[Message] = []
        total = 0
        while True:
            message = await receive()
            buffered.append(message)
            if message["type"] != "http.request":
                break  # e.g. http.disconnect: let the app see it
            total += len(message.get("body", b""))
            if total > self.max_bytes:
                await _send_413(send)
                return
            if not message.get("more_body", False):
                break

        async def replay() -> Message:
            if buffered:
                return buffered.pop(0)
            return await receive()

        await self.app(scope, replay, send)
