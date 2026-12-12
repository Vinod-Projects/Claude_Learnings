"""Background tasks: AI sentiment analysis of submitted responses.

``analyze_response`` is queued by the public submit endpoint (FastAPI
``BackgroundTasks``) and by the re-analyze endpoint. It opens its own sessions via
``app.database.SessionLocal`` (looked up at call time so tests can patch it) and
never raises. The synchronous DB work runs in worker threads (``asyncio.to_thread``)
so the event loop is never blocked by a query.

``periodic_stale_sweep`` (started by the app lifespan) re-queues responses stuck in
``pending`` every ``STALE_SWEEP_INTERVAL_SECONDS``.
"""

import asyncio
import logging
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import anthropic
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app import database
from app.config import settings
from app.models import Answer, Form, Response, SentimentLabel, SentimentStatus
from app.schemas.sentiment import SentimentResult
from app.services import sentiment_service

logger = logging.getLogger(__name__)

STALE_PENDING_AFTER = timedelta(minutes=5)
STALE_SWEEP_INTERVAL_SECONDS = 5 * 60

# Response ids whose analysis is currently running in this process.
_in_flight: set[int] = set()

# Strong references to fire-and-forget requeue tasks so they are not garbage collected.
_background_tasks: set[asyncio.Task[None]] = set()


@dataclass(frozen=True)
class _PreparedInput:
    feedback_text: str
    rating_context: str


def _load_pending(db: Session, response_id: int) -> Response | None:
    """Load the response with answers + questions, or None if missing / not pending."""
    response = db.scalars(
        select(Response)
        .where(Response.id == response_id)
        .options(selectinload(Response.answers).selectinload(Answer.question))
    ).first()
    if response is None or response.sentiment_status != SentimentStatus.PENDING:
        return None
    return response


def is_analysis_in_flight(response_id: int) -> bool:
    """True while ``analyze_response`` is running for this response in this process."""
    return response_id in _in_flight


def _mark_skipped(response: Response) -> None:
    response.sentiment_status = SentimentStatus.SKIPPED
    response.sentiment_label = sentiment_service.derive_label_from_ratings(response.answers)
    response.sentiment_score = None
    response.sentiment_summary = None
    response.key_topics = None
    response.analyzed_at = datetime.now(timezone.utc)


def _daily_limit_reached(db: Session, response: Response) -> int | None:
    """Return the owner's user id if they hit today's Claude analysis cap, else None.

    Counts the owner's responses completed by Claude since 00:00 UTC today.
    """
    owner_id = db.scalar(select(Form.user_id).where(Form.id == response.form_id))
    if owner_id is None:  # pragma: no cover - FK guarantees the form exists
        return None
    start_of_day = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    analysed_today = db.scalar(
        select(func.count(Response.id))
        .join(Form, Form.id == Response.form_id)
        .where(
            Form.user_id == owner_id,
            Response.sentiment_status == SentimentStatus.COMPLETED,
            Response.analyzed_at >= start_of_day,
        )
    )
    if (analysed_today or 0) >= settings.SENTIMENT_DAILY_LIMIT_PER_USER:
        return owner_id
    return None


def _prepare(response_id: int) -> _PreparedInput | None:
    """Phase 1: skip if needed (and commit), else return the prompt inputs.

    Skips (label derived from rating/NPS) when there is no API key, no free text,
    or the form owner reached ``SENTIMENT_DAILY_LIMIT_PER_USER`` today. The DB
    session is closed before Claude is called so no connection is held open during
    the API round-trip.
    """
    with database.SessionLocal() as db:
        response = _load_pending(db, response_id)
        if response is None:
            return None
        feedback_text = sentiment_service.build_feedback_text(response.answers)
        if not sentiment_service.has_api_key() or not feedback_text:
            _mark_skipped(response)
            db.commit()
            return None
        capped_owner = _daily_limit_reached(db, response)
        if capped_owner is not None:
            logger.warning(
                "Daily sentiment limit (%d) reached for user id=%s; response %s skipped",
                settings.SENTIMENT_DAILY_LIMIT_PER_USER,
                capped_owner,
                response_id,
            )
            _mark_skipped(response)
            db.commit()
            return None
        return _PreparedInput(
            feedback_text=feedback_text,
            rating_context=sentiment_service.build_rating_context(response.answers),
        )


def _store_result(response_id: int, result: SentimentResult | None) -> None:
    """Phase 3: write the outcome if the response still exists and is still pending."""
    with database.SessionLocal() as db:
        response = db.get(Response, response_id)
        if response is None or response.sentiment_status != SentimentStatus.PENDING:
            return
        if result is None:
            response.sentiment_status = SentimentStatus.FAILED
        else:
            response.sentiment_status = SentimentStatus.COMPLETED
            response.sentiment_label = SentimentLabel(result.label)
            response.sentiment_score = result.score
            response.sentiment_summary = result.summary
            response.key_topics = list(result.topics)
            response.analyzed_at = datetime.now(timezone.utc)
        db.commit()


def _mark_failed(response_id: int) -> None:
    """Best-effort: mark a still-pending response failed in a fresh transaction."""
    try:
        with database.SessionLocal() as db:
            response = db.get(Response, response_id)
            if response is not None and response.sentiment_status == SentimentStatus.PENDING:
                response.sentiment_status = SentimentStatus.FAILED
                db.commit()
    except Exception as exc:
        logger.error("Could not mark response %s as failed (%s)", response_id, type(exc).__name__)


async def analyze_response(response_id: int) -> None:
    """Classify one response's free-text answers with Claude and store the result.

    Idempotent: does nothing unless the response exists and is ``pending``.
    Outcomes: ``completed``, ``skipped`` (no API key / no free text; label derived
    from rating or NPS) or ``failed`` (refusal, API error, unexpected error).
    Never raises and never logs feedback text. A second call for a response whose
    analysis is already running in this process returns immediately.
    """
    if response_id in _in_flight:
        return
    _in_flight.add(response_id)
    try:
        await _analyze(response_id)
    finally:
        _in_flight.discard(response_id)


async def _analyze(response_id: int) -> None:
    try:
        prepared = await asyncio.to_thread(_prepare, response_id)
        if prepared is None:
            return
        try:
            result = await sentiment_service.classify(
                prepared.feedback_text, prepared.rating_context
            )
        except anthropic.RateLimitError as exc:
            logger.warning(
                "Sentiment rate-limited for response %s (%s)", response_id, type(exc).__name__
            )
            result = None
        except anthropic.APIStatusError as exc:
            logger.warning(
                "Sentiment API error for response %s (%s, status %s)",
                response_id,
                type(exc).__name__,
                exc.status_code,
            )
            result = None
        except anthropic.APIConnectionError as exc:
            logger.warning(
                "Sentiment connection error for response %s (%s)",
                response_id,
                type(exc).__name__,
            )
            result = None
        else:
            if result is None:
                logger.warning(
                    "Sentiment refused or unparseable output for response %s", response_id
                )
        await asyncio.to_thread(_store_result, response_id, result)
    except Exception as exc:
        # Exception messages (e.g. DB errors with bound params) may contain feedback
        # text, so log the type only.
        logger.error(
            "Unexpected sentiment failure for response %s (%s)", response_id, type(exc).__name__
        )
        await asyncio.to_thread(_mark_failed, response_id)


def _find_stale_pending_ids() -> list[int]:
    cutoff = datetime.now(timezone.utc) - STALE_PENDING_AFTER
    with database.SessionLocal() as db:
        return list(
            db.scalars(
                select(Response.id)
                .where(
                    Response.sentiment_status == SentimentStatus.PENDING,
                    Response.submitted_at < cutoff,
                )
                .order_by(Response.id)
            )
        )


async def _analyze_sequentially(response_ids: list[int]) -> None:
    for response_id in response_ids:
        await analyze_response(response_id)


def requeue_stale_pending() -> int:
    """Re-queue responses stuck in ``pending`` for more than 5 minutes.

    Background tasks are lost on restart, so the app lifespan calls this at startup.
    With a running event loop the analyses run sequentially in a background asyncio
    task (startup is not blocked); without one they run to completion before
    returning. Returns the number of responses queued.
    """
    response_ids = _find_stale_pending_ids()
    if not response_ids:
        return 0
    logger.info("Re-queueing %d stale pending sentiment analyses", len(response_ids))
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        asyncio.run(_analyze_sequentially(response_ids))
        return len(response_ids)
    task = loop.create_task(_analyze_sequentially(response_ids))
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)
    return len(response_ids)


async def sweep_stale_pending() -> int:
    """Analyse (sequentially) every response stuck in ``pending``; return how many."""
    response_ids = await asyncio.to_thread(_find_stale_pending_ids)
    if response_ids:
        logger.info("Stale sweep: re-queueing %d pending sentiment analyses", len(response_ids))
        await _analyze_sequentially(response_ids)
    return len(response_ids)


async def periodic_stale_sweep(interval_seconds: float = STALE_SWEEP_INTERVAL_SECONDS) -> None:
    """Run ``sweep_stale_pending`` every ``interval_seconds`` until cancelled.

    The first sweep runs one interval after start (startup has its own requeue).
    Errors are logged and the loop keeps going.
    """
    while True:
        await asyncio.sleep(interval_seconds)
        try:
            await sweep_stale_pending()
        except Exception as exc:
            logger.error("Stale pending sweep failed (%s)", type(exc).__name__)
