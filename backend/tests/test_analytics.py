"""Analytics endpoint tests: exact aggregation math, scoping, filters and validation."""

from datetime import date, datetime, time, timedelta, timezone
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.orm import Session

from app.models import (
    Answer,
    Form,
    Question,
    QuestionType,
    Response,
    SentimentLabel,
    SentimentStatus,
    User,
)
from app.services.analytics_service import (
    AnalyticsScope,
    build_topics_statement,
    compute_nps,
    day_expr,
)

URL = "/api/v1/analytics"
WINDOW: dict[str, Any] = {"date_from": "2026-06-01", "date_to": "2026-06-10"}


def _at(day: date, hour: int = 12, minute: int = 0) -> datetime:
    return datetime.combine(day, time(hour, minute), tzinfo=timezone.utc)


def _make_form(db: Session, owner: User, title: str, types: list[QuestionType]) -> Form:
    form = Form(user_id=owner.id, title=title)
    form.questions = [
        Question(position=i, type=t, label=f"{t.value} question", required=False)
        for i, t in enumerate(types)
    ]
    db.add(form)
    db.flush()
    return form


def _respond(
    db: Session,
    form: Form,
    when: datetime,
    *,
    rating: int | None = None,
    nps: int | None = None,
    text: str | None = None,
    label: SentimentLabel | None = None,
    status: SentimentStatus = SentimentStatus.COMPLETED,
    topics: list[str] | None = None,
) -> Response:
    by_type = {q.type: q for q in form.questions}
    response = Response(
        form_id=form.id,
        submitted_at=when,
        sentiment_status=status if label is not None else SentimentStatus.PENDING,
        sentiment_label=label,
        key_topics=topics,
    )
    if rating is not None:
        response.answers.append(
            Answer(question_id=by_type[QuestionType.RATING].id, value_number=rating)
        )
    if nps is not None:
        response.answers.append(Answer(question_id=by_type[QuestionType.NPS].id, value_number=nps))
    if text is not None:
        response.answers.append(
            Answer(question_id=by_type[QuestionType.LONG_TEXT].id, value_text=text)
        )
    db.add(response)
    db.flush()
    return response


@pytest.fixture()
def dataset(db: Session, user: User, other_user: User) -> dict[str, Any]:
    """Owner has forms A (rating, nps, text) and B (rating); other user has form C."""
    pos, neu, neg, mix = (
        SentimentLabel.POSITIVE,
        SentimentLabel.NEUTRAL,
        SentimentLabel.NEGATIVE,
        SentimentLabel.MIXED,
    )
    a = _make_form(
        db, user, "Cafe", [QuestionType.RATING, QuestionType.NPS, QuestionType.LONG_TEXT]
    )
    b = _make_form(db, user, "Shop", [QuestionType.RATING, QuestionType.LONG_TEXT])
    c = _make_form(db, other_user, "Rival", [QuestionType.RATING, QuestionType.NPS])
    d = date(2026, 6, 1)

    # In window (2026-06-01 .. 2026-06-10)
    _respond(db, a, _at(d), rating=5, nps=10, label=pos, topics=["Coffee", "service"])
    _respond(db, a, _at(d, 13), rating=4, nps=9, label=pos, topics=["coffee"])
    a3 = _respond(
        db, a, _at(d + timedelta(days=2)), rating=2, nps=3, text="Slow service",
        label=neg, topics=["service", "price"],
    )  # fmt: skip
    _respond(
        db, a, _at(d + timedelta(days=4)), rating=3, nps=7,
        label=neu, status=SentimentStatus.SKIPPED,
    )  # fmt: skip
    _respond(
        db, a, _at(d + timedelta(days=9), 23, 30), rating=5, nps=10,
        label=mix, topics=["coffee", "price"],
    )  # fmt: skip
    b1 = _respond(
        db, b, _at(d + timedelta(days=1)), rating=1, text="Too pricey",
        label=neg, topics=["price"],
    )  # fmt: skip
    _respond(db, b, _at(d + timedelta(days=9), 8), rating=4)  # pending, no label

    # Previous period (2026-05-22 .. 2026-05-31): 2 responses on form A
    _respond(db, a, _at(date(2026, 5, 25)), rating=1, nps=0, label=neg, topics=["price"])
    _respond(db, a, _at(date(2026, 5, 31), 23, 59), rating=5, label=pos)
    # After the window
    _respond(db, a, _at(date(2026, 6, 11), 0, 0), rating=1, label=neg, topics=["price"])

    # Other user's data inside the window must never be counted
    _respond(db, c, _at(d + timedelta(days=1)), rating=1, nps=0, label=neg, topics=["coffee"])
    _respond(db, c, _at(d + timedelta(days=3)), rating=1, nps=0, label=neg, topics=["coffee"])
    db.commit()
    return {"a": a, "b": b, "c": c, "a3": a3, "b1": b1}


# ----------------------------------------------------------------------- overview


def test_overview_all_forms(
    client: TestClient, auth_headers: dict[str, str], dataset: dict[str, Any]
) -> None:
    res = client.get(f"{URL}/overview", params=WINDOW, headers=auth_headers)
    assert res.status_code == 200, res.text
    assert res.json() == {
        "total_responses": 7,
        "avg_rating": 3.43,  # (5+4+2+3+5+1+4) / 7 = 3.4286
        "nps": 40,  # promoters 10,9,10; passive 7; detractor 3 -> (3-1)/5
        "positive_pct": 33.3,  # 2 positive / 6 analysed (pending one excluded)
        "sentiment_counts": {
            "positive": 2,
            "neutral": 1,
            "negative": 2,
            "mixed": 1,
            "unanalyzed": 1,
        },
        "responses_change_pct": 250.0,  # 7 vs 2
    }


def test_overview_form_filter(
    client: TestClient, auth_headers: dict[str, str], dataset: dict[str, Any]
) -> None:
    params = {**WINDOW, "form_id": dataset["a"].id}
    body = client.get(f"{URL}/overview", params=params, headers=auth_headers).json()
    assert body["total_responses"] == 5
    assert body["avg_rating"] == 3.8
    assert body["nps"] == 40
    assert body["positive_pct"] == 40.0
    assert body["sentiment_counts"] == {
        "positive": 2,
        "neutral": 1,
        "negative": 1,
        "mixed": 1,
        "unanalyzed": 0,
    }
    assert body["responses_change_pct"] == 150.0

    params = {**WINDOW, "form_id": dataset["b"].id}
    body = client.get(f"{URL}/overview", params=params, headers=auth_headers).json()
    assert body["total_responses"] == 2
    assert body["avg_rating"] == 2.5
    assert body["nps"] is None  # form B has no NPS question
    assert body["positive_pct"] == 0.0
    assert body["responses_change_pct"] is None  # nothing in the previous period


def test_overview_empty(client: TestClient, auth_headers: dict[str, str]) -> None:
    body = client.get(f"{URL}/overview", headers=auth_headers).json()
    assert body == {
        "total_responses": 0,
        "avg_rating": None,
        "nps": None,
        "positive_pct": None,
        "sentiment_counts": {
            "positive": 0,
            "neutral": 0,
            "negative": 0,
            "mixed": 0,
            "unanalyzed": 0,
        },
        "responses_change_pct": None,
    }


def test_other_user_sees_only_own_data(
    client: TestClient, other_auth_headers: dict[str, str], dataset: dict[str, Any]
) -> None:
    body = client.get(f"{URL}/overview", params=WINDOW, headers=other_auth_headers).json()
    assert body["total_responses"] == 2
    assert body["avg_rating"] == 1.0
    assert body["nps"] == -100
    assert body["sentiment_counts"]["negative"] == 2


def test_default_range_is_last_30_days(
    client: TestClient, db: Session, user: User, auth_headers: dict[str, str]
) -> None:
    form = _make_form(db, user, "Recent", [QuestionType.RATING])
    today = datetime.now(timezone.utc).date()
    _respond(db, form, _at(today, 0, 1), rating=5)
    _respond(db, form, _at(today - timedelta(days=29), 0, 1), rating=3)
    _respond(db, form, _at(today - timedelta(days=30), 12), rating=1)  # previous period
    db.commit()

    body = client.get(f"{URL}/overview", headers=auth_headers).json()
    assert body["total_responses"] == 2
    assert body["avg_rating"] == 4.0
    assert body["responses_change_pct"] == 100.0

    points = client.get(f"{URL}/trends", headers=auth_headers).json()["points"]
    assert len(points) == 30
    assert points[0]["date"] == (today - timedelta(days=29)).isoformat()
    assert points[-1]["date"] == today.isoformat()


# ----------------------------------------------------------------------- trends


def test_trends_zero_filled(
    client: TestClient, auth_headers: dict[str, str], dataset: dict[str, Any]
) -> None:
    res = client.get(f"{URL}/trends", params=WINDOW, headers=auth_headers)
    assert res.status_code == 200, res.text
    points = res.json()["points"]
    assert len(points) == 10
    assert [p["date"] for p in points] == [f"2026-06-{i:02d}" for i in range(1, 11)]
    by_date = {p["date"]: p for p in points}
    assert by_date["2026-06-01"] == {
        "date": "2026-06-01",
        "responses": 2,
        "positive": 2,
        "neutral": 0,
        "negative": 0,
        "mixed": 0,
        "avg_rating": 4.5,
    }
    assert by_date["2026-06-02"]["responses"] == 1  # other user's response not counted
    assert by_date["2026-06-02"]["negative"] == 1
    assert by_date["2026-06-02"]["avg_rating"] == 1.0
    assert by_date["2026-06-04"] == {
        "date": "2026-06-04",
        "responses": 0,
        "positive": 0,
        "neutral": 0,
        "negative": 0,
        "mixed": 0,
        "avg_rating": None,
    }
    assert by_date["2026-06-05"]["neutral"] == 1
    # 23:30 and 08:00 on the last day both land on 06-10 (UTC bucketing)
    assert by_date["2026-06-10"]["responses"] == 2
    assert by_date["2026-06-10"]["mixed"] == 1
    assert by_date["2026-06-10"]["avg_rating"] == 4.5
    assert sum(p["responses"] for p in points) == 7


def test_trends_single_day(
    client: TestClient, auth_headers: dict[str, str], dataset: dict[str, Any]
) -> None:
    params = {"date_from": "2026-06-10", "date_to": "2026-06-10"}
    points = client.get(f"{URL}/trends", params=params, headers=auth_headers).json()["points"]
    assert len(points) == 1
    assert points[0]["responses"] == 2


# ----------------------------------------------------------------------- topics


def test_topics_counts_and_order(
    client: TestClient, auth_headers: dict[str, str], dataset: dict[str, Any]
) -> None:
    res = client.get(f"{URL}/topics", params=WINDOW, headers=auth_headers)
    assert res.status_code == 200, res.text
    assert res.json()["topics"] == [
        {"topic": "coffee", "count": 3, "positive": 2, "neutral": 0, "negative": 0, "mixed": 1},
        {"topic": "price", "count": 3, "positive": 0, "neutral": 0, "negative": 2, "mixed": 1},
        {"topic": "service", "count": 2, "positive": 1, "neutral": 0, "negative": 1, "mixed": 0},
    ]


def test_topics_form_filter_and_top_ten(
    client: TestClient, db: Session, user: User, auth_headers: dict[str, str],
    dataset: dict[str, Any],
) -> None:  # fmt: skip
    params = {**WINDOW, "form_id": dataset["b"].id}
    topics = client.get(f"{URL}/topics", params=params, headers=auth_headers).json()["topics"]
    assert topics == [
        {"topic": "price", "count": 1, "positive": 0, "neutral": 0, "negative": 1, "mixed": 0}
    ]

    _respond(
        db, dataset["b"], _at(date(2026, 6, 6)), rating=3,
        label=SentimentLabel.NEUTRAL, topics=[f"topic{i:02d}" for i in range(12)],
    )  # fmt: skip
    db.commit()
    topics = client.get(f"{URL}/topics", params=WINDOW, headers=auth_headers).json()["topics"]
    assert len(topics) == 10
    assert [t["topic"] for t in topics[:3]] == ["coffee", "price", "service"]


def test_topics_statement_compiles_for_both_dialects() -> None:
    scope = AnalyticsScope(
        user_id=1, form_id=2, date_from=date(2026, 6, 1), date_to=date(2026, 6, 2)
    )
    pg_sql = str(build_topics_statement("postgresql", scope).compile(dialect=postgresql.dialect()))
    assert "jsonb_array_elements_text" in pg_sql
    assert "jsonb_typeof" in pg_sql
    lite_sql = str(build_topics_statement("sqlite", scope).compile(dialect=sqlite.dialect()))
    assert "json_each" in lite_sql
    pg_day = str(day_expr("postgresql").compile(dialect=postgresql.dialect()))
    assert "timezone" in pg_day and "DATE" in pg_day
    assert "date(" in str(day_expr("sqlite").compile(dialect=sqlite.dialect()))


# ----------------------------------------------------------------------- recent negative


def test_recent_negative_order_and_limit(
    client: TestClient, auth_headers: dict[str, str], dataset: dict[str, Any]
) -> None:
    res = client.get(f"{URL}/recent-negative", params=WINDOW, headers=auth_headers)
    assert res.status_code == 200, res.text
    items = res.json()
    assert [i["id"] for i in items] == [dataset["a3"].id, dataset["b1"].id]
    first = items[0]
    assert first["form_title"] == "Cafe"
    assert first["sentiment_label"] == "negative"
    assert first["rating"] == 2
    assert first["nps"] == 3
    assert first["excerpt"] == "Slow service"

    params = {**WINDOW, "limit": 1}
    items = client.get(f"{URL}/recent-negative", params=params, headers=auth_headers).json()
    assert [i["id"] for i in items] == [dataset["a3"].id]

    params = {**WINDOW, "form_id": dataset["b"].id}
    items = client.get(f"{URL}/recent-negative", params=params, headers=auth_headers).json()
    assert [i["id"] for i in items] == [dataset["b1"].id]


@pytest.mark.parametrize("limit", [0, 21])
def test_recent_negative_limit_bounds(
    client: TestClient, auth_headers: dict[str, str], limit: int
) -> None:
    res = client.get(f"{URL}/recent-negative", params={"limit": limit}, headers=auth_headers)
    assert res.status_code == 422


# ----------------------------------------------------------------------- access + validation


@pytest.mark.parametrize("endpoint", ["overview", "trends", "topics", "recent-negative"])
def test_other_users_form_is_404(
    client: TestClient, auth_headers: dict[str, str], dataset: dict[str, Any], endpoint: str
) -> None:
    res = client.get(f"{URL}/{endpoint}", params={"form_id": dataset["c"].id}, headers=auth_headers)
    assert res.status_code == 404
    assert res.json() == {"detail": "Form not found"}


@pytest.mark.parametrize("endpoint", ["overview", "trends", "topics", "recent-negative"])
def test_requires_auth(client: TestClient, endpoint: str) -> None:
    assert client.get(f"{URL}/{endpoint}").status_code == 401


@pytest.mark.parametrize(
    "params",
    [
        {"date_from": "2026-06-10", "date_to": "2026-06-01"},  # reversed
        {"date_from": "2025-01-01", "date_to": "2026-01-02"},  # 367 days
        {"date_from": "not-a-date"},
    ],
)
def test_invalid_date_range_422(
    client: TestClient, auth_headers: dict[str, str], params: dict[str, str]
) -> None:
    res = client.get(f"{URL}/overview", params=params, headers=auth_headers)
    assert res.status_code == 422


def test_max_range_366_days_ok(client: TestClient, auth_headers: dict[str, str]) -> None:
    params = {"date_from": "2025-01-01", "date_to": "2026-01-01"}
    res = client.get(f"{URL}/trends", params=params, headers=auth_headers)
    assert res.status_code == 200
    assert len(res.json()["points"]) == 366


@pytest.mark.parametrize(
    ("promoters", "detractors", "total", "expected"),
    [(3, 1, 5, 40), (0, 0, 0, None), (1, 2, 3, -33), (1, 0, 2, 50), (0, 3, 3, -100)],
)
def test_compute_nps(promoters: int, detractors: int, total: int, expected: int | None) -> None:
    assert compute_nps(promoters, detractors, total) == expected
