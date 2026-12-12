"""Collect module business logic: public submission, answer validation, response
listing/filtering, and the ``ResponseSummary`` builder shared with Analytics.

Exports used by other modules:
    build_response_summary(response, form_title) -> ResponseSummary
    summary_query_options() -> loader options that make building summaries N+1-free
"""

import hashlib
import logging
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import ColumnElement, and_, func, select
from sqlalchemy.orm import Session, selectinload
from sqlalchemy.orm.interfaces import LoaderOption

from app.config import settings
from app.exceptions import AppError, ConflictError, GoneError, NotFoundError
from app.models import (
    CHOICE_QUESTION_TYPES,
    TEXT_QUESTION_TYPES,
    Answer,
    Form,
    Question,
    QuestionType,
    Response,
    SentimentLabel,
    SentimentStatus,
)
from app.schemas.response import (
    EXCERPT_LENGTH,
    AnswerIn,
    AnswerOut,
    PublicForm,
    PublicQuestion,
    ResponseDetail,
    ResponsePage,
    ResponseSummary,
    SubmitRequest,
)

logger = logging.getLogger(__name__)

TEXT_MAX_LENGTH: dict[QuestionType, int] = {
    QuestionType.SHORT_TEXT: 200,
    QuestionType.LONG_TEXT: 2000,
}
NUMBER_RANGE: dict[QuestionType, tuple[int, int]] = {
    QuestionType.RATING: (1, 5),
    QuestionType.NPS: (0, 10),
}


class AnswerValidationError(AppError):
    """Submitted answers do not match the form's questions (422)."""

    status_code = 422
    default_detail = "Invalid answers"


# --------------------------------------------------------------------------- #
# Summary helpers (shared with Analytics)                                     #
# --------------------------------------------------------------------------- #


def summary_query_options() -> list[LoaderOption]:
    """Loader options for ``select(Response)`` so summaries/details need no extra queries.

    Loads ``Response.form`` and ``Response.answers`` -> ``Answer.question`` in batches.
    """
    return [
        selectinload(Response.form),
        selectinload(Response.answers).selectinload(Answer.question),
    ]


def _ordered_answers(response: Response) -> list[Answer]:
    return sorted(response.answers, key=lambda a: (a.question.position, a.id))


def build_response_summary(response: Response, form_title: str) -> ResponseSummary:
    """Build the list-row view of a response (``rating``/``nps``/``excerpt`` from answers)."""
    rating: int | None = None
    nps: int | None = None
    excerpt: str | None = None
    for answer in _ordered_answers(response):
        qtype = answer.question.type
        if qtype == QuestionType.RATING and rating is None:
            rating = answer.value_number
        elif qtype == QuestionType.NPS and nps is None:
            nps = answer.value_number
        elif qtype in TEXT_QUESTION_TYPES and excerpt is None and answer.value_text:
            excerpt = answer.value_text[:EXCERPT_LENGTH]
    return ResponseSummary(
        id=response.id,
        form_id=response.form_id,
        form_title=form_title,
        submitted_at=response.submitted_at,
        source=response.source,
        respondent_name=response.respondent_name,
        sentiment_status=response.sentiment_status,
        sentiment_label=response.sentiment_label,
        sentiment_score=response.sentiment_score,
        sentiment_summary=response.sentiment_summary,
        rating=rating,
        nps=nps,
        excerpt=excerpt,
    )


def build_response_detail(response: Response) -> ResponseDetail:
    """Full view of a response including answers with their question labels."""
    summary = build_response_summary(response, response.form.title)
    answers = [
        AnswerOut(
            question_id=a.question_id,
            question_label=a.question.label,
            question_type=a.question.type,
            value_text=a.value_text,
            value_number=a.value_number,
            value_choices=a.value_choices,
        )
        for a in _ordered_answers(response)
    ]
    return ResponseDetail(
        **summary.model_dump(),
        respondent_email=response.respondent_email,
        key_topics=response.key_topics,
        analyzed_at=response.analyzed_at,
        answers=answers,
    )


# --------------------------------------------------------------------------- #
# Public form + submission                                                    #
# --------------------------------------------------------------------------- #


def get_public_form_model(db: Session, public_id: str) -> Form:
    """Return an active form by public id; 404 unknown, 410 inactive."""
    form = db.scalar(
        select(Form).where(Form.public_id == public_id).options(selectinload(Form.questions))
    )
    if form is None:
        raise NotFoundError("Form not found")
    if not form.is_active:
        raise GoneError("This form is no longer accepting responses")
    return form


def _active_questions(form: Form) -> list[Question]:
    return [q for q in form.questions if not q.is_archived]


def to_public_form(form: Form) -> PublicForm:
    return PublicForm(
        public_id=form.public_id,
        title=form.title,
        description=form.description,
        collect_contact=form.collect_contact,
        questions=[PublicQuestion.model_validate(q) for q in _active_questions(form)],
    )


def hash_ip(ip: str) -> str:
    """Salted SHA-256 of a client IP (raw IPs are never stored)."""
    return hashlib.sha256((settings.IP_HASH_SALT + ip).encode("utf-8")).hexdigest()


@dataclass
class _CleanAnswer:
    question: Question
    value_text: str | None = None
    value_number: int | None = None
    value_choices: list[str] | None = None


def _clean_answer(question: Question, answer: AnswerIn) -> _CleanAnswer | None:
    """Validate one answer against its question. Returns None when it is blank."""
    label = f'"{question.label}"'
    qtype = question.type

    if qtype in NUMBER_RANGE:
        if answer.value_text is not None or answer.value_choices is not None:
            raise AnswerValidationError(f"{label} expects a number")
        if answer.value_number is None:
            return None
        low, high = NUMBER_RANGE[qtype]
        if not low <= answer.value_number <= high:
            raise AnswerValidationError(f"{label} must be between {low} and {high}")
        return _CleanAnswer(question, value_number=answer.value_number)

    if qtype in TEXT_QUESTION_TYPES:
        if answer.value_number is not None or answer.value_choices is not None:
            raise AnswerValidationError(f"{label} expects text")
        text = (answer.value_text or "").strip()
        if not text:
            return None
        max_len = TEXT_MAX_LENGTH[qtype]
        if len(text) > max_len:
            raise AnswerValidationError(f"{label} must be at most {max_len} characters")
        return _CleanAnswer(question, value_text=text)

    if qtype in CHOICE_QUESTION_TYPES:
        if answer.value_number is not None or answer.value_text is not None:
            raise AnswerValidationError(f"{label} expects a choice")
        choices = answer.value_choices or []
        if not choices:
            return None
        options = question.options or []
        if any(c not in options for c in choices):
            raise AnswerValidationError(f"{label} has an unknown option")
        if len(set(choices)) != len(choices):
            raise AnswerValidationError(f"{label} has duplicate options")
        if qtype == QuestionType.SINGLE_CHOICE and len(choices) != 1:
            raise AnswerValidationError(f"{label} accepts exactly one option")
        return _CleanAnswer(question, value_choices=list(choices))

    raise AnswerValidationError(f"{label} has an unsupported type")  # pragma: no cover


def validate_answers(form: Form, answers: Sequence[AnswerIn]) -> list[_CleanAnswer]:
    """Check answers against the form's active questions; raise 422 on any problem."""
    questions = {q.id: q for q in _active_questions(form)}
    seen: set[int] = set()
    cleaned: dict[int, _CleanAnswer] = {}
    for answer in answers:
        if answer.question_id in seen:
            raise AnswerValidationError("Each question can be answered only once")
        seen.add(answer.question_id)
        question = questions.get(answer.question_id)
        if question is None:
            raise AnswerValidationError("Answer refers to an unknown question")
        clean = _clean_answer(question, answer)
        if clean is not None:
            cleaned[question.id] = clean

    missing = [q for q in questions.values() if q.required and q.id not in cleaned]
    if missing:
        raise AnswerValidationError(f'"{missing[0].label}" is required')
    if not cleaned:
        raise AnswerValidationError("Please answer at least one question")
    return sorted(cleaned.values(), key=lambda c: (c.question.position, c.question.id))


def create_response(
    db: Session, form: Form, payload: SubmitRequest, client_ip: str | None
) -> Response:
    """Validate and store a submission with ``sentiment_status=pending``."""
    cleaned = validate_answers(form, payload.answers)
    response = Response(
        form_id=form.id,
        source=payload.source,
        ip_hash=hash_ip(client_ip) if client_ip else None,
        sentiment_status=SentimentStatus.PENDING,
    )
    if form.collect_contact:
        response.respondent_name = payload.respondent_name
        response.respondent_email = (
            str(payload.respondent_email) if payload.respondent_email else None
        )
    response.answers = [
        Answer(
            question_id=c.question.id,
            value_text=c.value_text,
            value_number=c.value_number,
            value_choices=c.value_choices,
        )
        for c in cleaned
    ]
    db.add(response)
    db.commit()
    logger.info("Stored response %s for form %s", response.id, form.id)
    return response


# --------------------------------------------------------------------------- #
# Owner-facing queries                                                        #
# --------------------------------------------------------------------------- #


@dataclass
class ResponseFilters:
    sentiment: SentimentLabel | None = None
    date_from: date | None = None
    date_to: date | None = None
    min_rating: int | None = None
    q: str | None = None


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _filter_conditions(form_id: int, filters: ResponseFilters) -> list[ColumnElement[bool]]:
    conds: list[ColumnElement[bool]] = [Response.form_id == form_id]
    if filters.sentiment is not None:
        conds.append(Response.sentiment_label == filters.sentiment)
    if filters.date_from is not None:
        start = datetime.combine(filters.date_from, time.min, tzinfo=timezone.utc)
        conds.append(Response.submitted_at >= start)
    if filters.date_to is not None:
        end = datetime.combine(filters.date_to + timedelta(days=1), time.min, tzinfo=timezone.utc)
        conds.append(Response.submitted_at < end)
    if filters.min_rating is not None:
        rated = (
            select(Answer.response_id)
            .join(Question, Answer.question_id == Question.id)
            .where(
                and_(
                    Question.type == QuestionType.RATING,
                    Answer.value_number >= filters.min_rating,
                )
            )
        )
        conds.append(Response.id.in_(rated))
    term = (filters.q or "").strip().lower()
    if term:
        pattern = f"%{_escape_like(term)}%"
        matched = (
            select(Answer.response_id)
            .join(Question, Answer.question_id == Question.id)
            .where(
                and_(
                    Question.type.in_(list(TEXT_QUESTION_TYPES)),
                    func.lower(Answer.value_text).like(pattern, escape="\\"),
                )
            )
        )
        conds.append(Response.id.in_(matched))
    return conds


def list_responses(
    db: Session, form: Form, filters: ResponseFilters, page: int, page_size: int
) -> ResponsePage:
    """Newest-first page of a form's responses matching ``filters``."""
    conds = _filter_conditions(form.id, filters)
    total = db.scalar(select(func.count()).select_from(Response).where(*conds)) or 0
    rows = db.scalars(
        select(Response)
        .where(*conds)
        .options(selectinload(Response.answers).selectinload(Answer.question))
        .order_by(Response.submitted_at.desc(), Response.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return ResponsePage(
        items=[build_response_summary(r, form.title) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


def get_owned_response(db: Session, response_id: int, user_id: int) -> Response:
    """Return a response whose form belongs to ``user_id``, else 404."""
    response = db.scalar(
        select(Response)
        .join(Form, Response.form_id == Form.id)
        .where(Response.id == response_id, Form.user_id == user_id)
        .options(*summary_query_options())
    )
    if response is None:
        raise NotFoundError("Response not found")
    return response


def delete_response(db: Session, response: Response) -> None:
    db.delete(response)
    db.commit()


ANALYSIS_IN_PROGRESS_WINDOW = timedelta(minutes=5)
ANALYSIS_IN_PROGRESS_DETAIL = "Analysis already in progress"


def ensure_not_analyzing(response: Response, *, running: bool = False) -> None:
    """Raise 409 if an analysis of ``response`` is (probably) still under way.

    ``running`` is True when this process is analysing it right now. Otherwise a
    ``pending`` response that was never analysed and was submitted less than
    ``ANALYSIS_IN_PROGRESS_WINDOW`` ago still has its submit-time task queued.
    """
    if response.sentiment_status != SentimentStatus.PENDING:
        return
    recent = response.submitted_at > datetime.now(timezone.utc) - ANALYSIS_IN_PROGRESS_WINDOW
    if running or (response.analyzed_at is None and recent):
        raise ConflictError(ANALYSIS_IN_PROGRESS_DETAIL)


def reset_sentiment(db: Session, response: Response) -> Response:
    """Clear sentiment results and mark the response pending for re-analysis."""
    response.sentiment_status = SentimentStatus.PENDING
    response.sentiment_label = None
    response.sentiment_score = None
    response.sentiment_summary = None
    response.key_topics = None
    response.analyzed_at = None
    db.commit()
    return response
