"""Analytics aggregations for the dashboard.

Every query is scoped to the current user's forms (``Form.user_id``), optionally to a
single form, and to a ``[start, end)`` UTC datetime window built from inclusive dates.
All counting/averaging happens in SQL; Python only zero-fills days and rounds.

Portability (SQLite for local/tests, PostgreSQL in production):

* Day bucketing: ``date(submitted_at)`` on SQLite (values are stored as UTC text), and
  ``CAST(timezone('UTC', submitted_at) AS DATE)`` on PostgreSQL so the bucket is the UTC
  day whatever the session time zone. Results are normalised to ``datetime.date``.
* Topics: ``key_topics`` is a JSON list. It is unnested in SQL with a table-valued
  function joined to ``responses``: ``jsonb_array_elements_text`` on PostgreSQL (guarded
  with ``jsonb_typeof = 'array'`` so JSON ``null``/scalars do not raise) and ``json_each``
  on SQLite (filtered to ``type = 'text'``). A function call in FROM is implicitly
  LATERAL on PostgreSQL and correlated on SQLite, so one statement shape serves both.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from sqlalchemy import (
    Date,
    Select,
    and_,
    case,
    cast,
    func,
    literal,
    select,
    true,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Session
from sqlalchemy.sql.elements import ColumnElement

from app.models import (
    Answer,
    Form,
    Question,
    QuestionType,
    Response,
    SentimentLabel,
    SentimentStatus,
)
from app.schemas.analytics import (
    AnalyticsOverview,
    AnalyticsTopics,
    AnalyticsTrends,
    SentimentCounts,
    TopicStat,
    TrendPoint,
)
from app.schemas.response import ResponseSummary
from app.services.response_service import build_response_summary, summary_query_options

DEFAULT_RANGE_DAYS = 30
MAX_RANGE_DAYS = 366
TOP_TOPICS = 10
LABELS: tuple[SentimentLabel, ...] = (
    SentimentLabel.POSITIVE,
    SentimentLabel.NEUTRAL,
    SentimentLabel.NEGATIVE,
    SentimentLabel.MIXED,
)


class InvalidDateRangeError(ValueError):
    """Raised when the requested date range is reversed or too long."""


@dataclass(frozen=True)
class AnalyticsScope:
    """Who and what to aggregate: a user's forms (or one form) over inclusive dates."""

    user_id: int
    form_id: int | None
    date_from: date
    date_to: date

    @property
    def days(self) -> int:
        return (self.date_to - self.date_from).days + 1

    @property
    def start(self) -> datetime:
        return datetime.combine(self.date_from, time.min, tzinfo=timezone.utc)

    @property
    def end(self) -> datetime:
        """Exclusive upper bound (midnight UTC after ``date_to``)."""
        return datetime.combine(self.date_to + timedelta(days=1), time.min, tzinfo=timezone.utc)

    def previous(self) -> "AnalyticsScope":
        """The period of equal length immediately before this one."""
        prev_to = self.date_from - timedelta(days=1)
        return AnalyticsScope(
            user_id=self.user_id,
            form_id=self.form_id,
            date_from=prev_to - timedelta(days=self.days - 1),
            date_to=prev_to,
        )


def today_utc() -> date:
    return datetime.now(timezone.utc).date()


def resolve_date_range(date_from: date | None, date_to: date | None) -> tuple[date, date]:
    """Apply defaults (last 30 days incl. today, UTC) and validate the range."""
    if date_to is None:
        date_to = today_utc() if date_from is None else max(date_from, today_utc())
    if date_from is None:
        date_from = date_to - timedelta(days=DEFAULT_RANGE_DAYS - 1)
    if date_from > date_to:
        raise InvalidDateRangeError("date_from must be on or before date_to")
    if (date_to - date_from).days + 1 > MAX_RANGE_DAYS:
        raise InvalidDateRangeError(f"Date range cannot exceed {MAX_RANGE_DAYS} days")
    return date_from, date_to


# --------------------------------------------------------------------------- helpers


def _dialect(db: Session) -> str:
    return db.get_bind().dialect.name


def _scope_filters(scope: AnalyticsScope) -> list[ColumnElement[bool]]:
    filters: list[ColumnElement[bool]] = [
        Form.user_id == scope.user_id,
        Response.submitted_at >= scope.start,
        Response.submitted_at < scope.end,
    ]
    if scope.form_id is not None:
        filters.append(Form.id == scope.form_id)
    return filters


def day_expr(dialect: str) -> ColumnElement[Any]:
    """UTC calendar day of ``Response.submitted_at`` for ``dialect``."""
    if dialect == "postgresql":
        return cast(func.timezone("UTC", Response.submitted_at), Date)
    return func.date(Response.submitted_at)


def _to_date(value: Any) -> date:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value)[:10])


def _count_label(label: SentimentLabel) -> ColumnElement[int]:
    return func.coalesce(func.sum(case((Response.sentiment_label == label, 1), else_=0)), 0)


def _round_half_up(value: float, places: int = 0) -> Decimal:
    exp = Decimal(1).scaleb(-places)
    return Decimal(str(value)).quantize(exp, rounding=ROUND_HALF_UP)


def _round_avg(value: Any) -> float | None:
    if value is None:
        return None
    return float(_round_half_up(float(value), 2))


def _pct(part: int, whole: int) -> float | None:
    if whole == 0:
        return None
    return float(_round_half_up(part * 100 / whole, 1))


def compute_nps(promoters: int, detractors: int, total: int) -> int | None:
    """NPS = round(100 × (promoters − detractors) / total); None without answers."""
    if total == 0:
        return None
    return int(_round_half_up(100 * (promoters - detractors) / total))


def _rating_answers_stmt(scope: AnalyticsScope, *columns: Any) -> Select[Any]:
    return (
        select(*columns)
        .select_from(Answer)
        .join(Response, Response.id == Answer.response_id)
        .join(Form, Form.id == Response.form_id)
        .join(Question, Question.id == Answer.question_id)
        .where(
            *_scope_filters(scope),
            Question.type == QuestionType.RATING,
            Answer.value_number.is_not(None),
        )
    )


def _count_responses(db: Session, scope: AnalyticsScope) -> int:
    stmt = (
        select(func.count(Response.id))
        .select_from(Response)
        .join(Form, Form.id == Response.form_id)
        .where(*_scope_filters(scope))
    )
    return int(db.scalar(stmt) or 0)


# --------------------------------------------------------------------------- endpoints


def get_overview(db: Session, scope: AnalyticsScope) -> AnalyticsOverview:
    analysed = and_(
        Response.sentiment_label.is_not(None),
        Response.sentiment_status.in_([SentimentStatus.COMPLETED, SentimentStatus.SKIPPED]),
    )
    counts_stmt = (
        select(
            func.count(Response.id),
            *(_count_label(label) for label in LABELS),
            func.coalesce(func.sum(case((Response.sentiment_label.is_(None), 1), else_=0)), 0),
            func.coalesce(func.sum(case((analysed, 1), else_=0)), 0),
            func.coalesce(
                func.sum(
                    case(
                        (and_(analysed, Response.sentiment_label == SentimentLabel.POSITIVE), 1),
                        else_=0,
                    )
                ),
                0,
            ),
        )
        .select_from(Response)
        .join(Form, Form.id == Response.form_id)
        .where(*_scope_filters(scope))
    )
    row = db.execute(counts_stmt).one()
    total, pos, neu, neg, mixed, unanalyzed, analysed_n, analysed_pos = (int(v) for v in row)

    avg_rating = db.scalar(_rating_answers_stmt(scope, func.avg(Answer.value_number)))

    nps_stmt = (
        select(
            func.count(Answer.id),
            func.coalesce(func.sum(case((Answer.value_number >= 9, 1), else_=0)), 0),
            func.coalesce(func.sum(case((Answer.value_number <= 6, 1), else_=0)), 0),
        )
        .select_from(Answer)
        .join(Response, Response.id == Answer.response_id)
        .join(Form, Form.id == Response.form_id)
        .join(Question, Question.id == Answer.question_id)
        .where(
            *_scope_filters(scope),
            Question.type == QuestionType.NPS,
            Answer.value_number.is_not(None),
        )
    )
    nps_total, promoters, detractors = (int(v) for v in db.execute(nps_stmt).one())

    previous_total = _count_responses(db, scope.previous())
    change_pct = (
        None
        if previous_total == 0
        else float(_round_half_up((total - previous_total) * 100 / previous_total, 1))
    )

    return AnalyticsOverview(
        total_responses=total,
        avg_rating=_round_avg(avg_rating),
        nps=compute_nps(promoters, detractors, nps_total),
        positive_pct=_pct(analysed_pos, analysed_n),
        sentiment_counts=SentimentCounts(
            positive=pos, neutral=neu, negative=neg, mixed=mixed, unanalyzed=unanalyzed
        ),
        responses_change_pct=change_pct,
    )


def get_trends(db: Session, scope: AnalyticsScope) -> AnalyticsTrends:
    day = day_expr(_dialect(db)).label("day")
    counts_stmt = (
        select(day, func.count(Response.id), *(_count_label(label) for label in LABELS))
        .select_from(Response)
        .join(Form, Form.id == Response.form_id)
        .where(*_scope_filters(scope))
        .group_by(day)
    )
    by_day: dict[date, tuple[int, ...]] = {
        _to_date(r[0]): tuple(int(v) for v in r[1:]) for r in db.execute(counts_stmt).all()
    }

    rating_day = day_expr(_dialect(db)).label("day")
    rating_stmt = _rating_answers_stmt(scope, rating_day, func.avg(Answer.value_number))
    rating_stmt = rating_stmt.group_by(rating_day)
    rating_by_day = {_to_date(r[0]): _round_avg(r[1]) for r in db.execute(rating_stmt).all()}

    points: list[TrendPoint] = []
    for offset in range(scope.days):
        current = scope.date_from + timedelta(days=offset)
        responses, pos, neu, neg, mixed = by_day.get(current, (0, 0, 0, 0, 0))
        points.append(
            TrendPoint(
                date=current,
                responses=responses,
                positive=pos,
                neutral=neu,
                negative=neg,
                mixed=mixed,
                avg_rating=rating_by_day.get(current),
            )
        )
    return AnalyticsTrends(points=points)


def build_topics_statement(dialect: str, scope: AnalyticsScope) -> Select[Any]:
    """Top topics statement for ``dialect`` (exposed so tests can compile the PG form)."""
    if dialect == "postgresql":
        topics_json = case(
            (func.jsonb_typeof(Response.key_topics) == "array", Response.key_topics),
            else_=cast(literal("[]"), JSONB),
        )
        elements = func.jsonb_array_elements_text(topics_json).table_valued("value").alias("t")
        value_filter: list[ColumnElement[bool]] = [elements.c.value.is_not(None)]
    else:
        elements = func.json_each(Response.key_topics).table_valued("value", "type").alias("t")
        value_filter = [elements.c.type == "text"]

    topic = func.lower(func.trim(elements.c.value)).label("topic")
    count = func.count().label("count")
    return (
        select(topic, count, *(_count_label(label) for label in LABELS))
        .select_from(Response)
        .join(Form, Form.id == Response.form_id)
        .join(elements, true())
        .where(*_scope_filters(scope), Response.key_topics.is_not(None), *value_filter)
        .group_by(topic)
        .having(func.length(topic) > 0)
        .order_by(count.desc(), topic.asc())
        .limit(TOP_TOPICS)
    )


def get_topics(db: Session, scope: AnalyticsScope) -> AnalyticsTopics:
    rows = db.execute(build_topics_statement(_dialect(db), scope)).all()
    return AnalyticsTopics(
        topics=[
            TopicStat(
                topic=str(r[0]),
                count=int(r[1]),
                positive=int(r[2]),
                neutral=int(r[3]),
                negative=int(r[4]),
                mixed=int(r[5]),
            )
            for r in rows
        ]
    )


def get_recent_negative(db: Session, scope: AnalyticsScope, limit: int) -> list[ResponseSummary]:
    stmt = (
        select(Response, Form.title)
        .join(Form, Form.id == Response.form_id)
        .where(*_scope_filters(scope), Response.sentiment_label == SentimentLabel.NEGATIVE)
        .options(*summary_query_options())
        .order_by(Response.submitted_at.desc(), Response.id.desc())
        .limit(limit)
    )
    rows: Sequence[Any] = db.execute(stmt).all()
    return [build_response_summary(response, title) for response, title in rows]
