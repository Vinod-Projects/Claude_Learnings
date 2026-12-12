"""FeedbackHub API entry point."""

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded

from app import tasks
from app.config import settings
from app.exceptions import register_exception_handlers
from app.middleware import BodySizeLimitMiddleware
from app.rate_limit import limiter
from app.routers import analytics, auth, forms, public, responses, share

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("app")

API_PREFIX = "/api/v1"


async def _requeue_stale_sentiment_tasks() -> None:
    """Startup: re-queue analyses left ``pending`` by a previous process."""
    try:
        tasks.requeue_stale_pending()
    except Exception:
        logger.exception("Failed to requeue stale pending sentiment analyses")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    await _requeue_stale_sentiment_tasks()
    # Periodic sweep: the first run happens one interval after startup.
    sweeper = asyncio.create_task(tasks.periodic_stale_sweep())
    try:
        yield
    finally:
        sweeper.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await sweeper


RATE_LIMITED_DETAIL = "Too many requests. Please try again later."
DEFAULT_RETRY_AFTER_SECONDS = 60


def _retry_after_seconds(exc: RateLimitExceeded) -> int:
    """Window length of the exceeded limit in seconds (e.g. 60 for ``N/minute``)."""
    if exc.limit is None:
        return DEFAULT_RETRY_AFTER_SECONDS
    return max(1, int(exc.limit.limit.get_expiry()))


async def rate_limit_exceeded_handler(_request: Request, exc: Exception) -> JSONResponse:
    """429 with the contract's ``{"detail": ...}`` body and a ``Retry-After`` header."""
    retry_after = (
        _retry_after_seconds(exc)
        if isinstance(exc, RateLimitExceeded)
        else DEFAULT_RETRY_AFTER_SECONDS
    )
    return JSONResponse(
        status_code=429,
        content={"detail": RATE_LIMITED_DETAIL},
        headers={"Retry-After": str(retry_after)},
    )


app = FastAPI(title="FeedbackHub API", version="1.0.0", lifespan=lifespan)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)
register_exception_handlers(app)

# Middleware added last runs first: CORS stays outermost so 413s still carry CORS headers.
app.add_middleware(BodySizeLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=False,  # bearer tokens in headers; no cookies
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

for _module in (auth, forms, share, public, responses, analytics):
    app.include_router(_module.router, prefix=API_PREFIX)


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}
