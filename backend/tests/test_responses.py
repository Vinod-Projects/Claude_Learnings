"""Tests for owner-facing response endpoints (list, filters, detail, delete, analyze)."""

from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import tasks
from app.models import (
    Answer,
    Form,
    Question,
    QuestionType,
    Response,
    ResponseSource,
    SentimentLabel,
    SentimentStatus,
    User,
)
from app.rate_limit import limiter


def make_form(db: Session, user: User, title: str = "Shop") -> Form:
    form = Form(user_id=user.id, title=title)
    form.questions = [
        Question(position=0, type=QuestionType.RATING, label="Rating"),
        Question(position=1, type=QuestionType.NPS, label="NPS"),
        Question(position=2, type=QuestionType.LONG_TEXT, label="Comments"),
        Question(
            position=3, type=QuestionType.MULTI_CHOICE, label="Liked", options=["Food", "Staff"]
        ),
    ]
    db.add(form)
    db.commit()
    return form


def add_response(
    db: Session,
    form: Form,
    *,
    rating: int | None = None,
    nps: int | None = None,
    text: str | None = None,
    label: SentimentLabel | None = None,
    submitted_at: datetime | None = None,
    status: SentimentStatus = SentimentStatus.COMPLETED,
) -> Response:
    q = {question.type: question for question in form.questions}
    response = Response(
        form_id=form.id,
        source=ResponseSource.QR,
        sentiment_status=status,
        sentiment_label=label,
        sentiment_score=0.8 if label == SentimentLabel.POSITIVE else None,
        sentiment_summary="Summary" if label else None,
        key_topics=["food"] if label else None,
        submitted_at=submitted_at or datetime.now(timezone.utc),
    )
    answers = []
    if rating is not None:
        answers.append(Answer(question_id=q[QuestionType.RATING].id, value_number=rating))
    if nps is not None:
        answers.append(Answer(question_id=q[QuestionType.NPS].id, value_number=nps))
    if text is not None:
        answers.append(Answer(question_id=q[QuestionType.LONG_TEXT].id, value_text=text))
    answers.append(Answer(question_id=q[QuestionType.MULTI_CHOICE].id, value_choices=["Food"]))
    response.answers = answers
    db.add(response)
    db.commit()
    return response


@pytest.fixture()
def form(db: Session, user: User) -> Form:
    return make_form(db, user)


def list_url(form: Form) -> str:
    return f"/api/v1/forms/{form.id}/responses"


# ---------------------------------------------------------------- list


def test_list_newest_first_with_summary_fields(
    client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]
) -> None:
    now = datetime.now(timezone.utc)
    add_response(db, form, rating=2, text="old one", submitted_at=now - timedelta(hours=2))
    add_response(
        db, form, rating=5, nps=10, text="x" * 300, label=SentimentLabel.POSITIVE, submitted_at=now
    )
    res = client.get(list_url(form), headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 2
    assert body["page"] == 1 and body["page_size"] == 20
    first = body["items"][0]
    assert first["rating"] == 5
    assert first["nps"] == 10
    assert first["excerpt"] == "x" * 140
    assert first["form_title"] == "Shop"
    assert first["source"] == "qr"
    assert first["sentiment_label"] == "positive"
    assert body["items"][1]["excerpt"] == "old one"


def test_pagination(
    client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]
) -> None:
    base = datetime.now(timezone.utc)
    for i in range(5):
        add_response(db, form, rating=i + 1, submitted_at=base - timedelta(minutes=i))
    res = client.get(list_url(form), params={"page": 2, "page_size": 2}, headers=auth_headers)
    body = res.json()
    assert body["total"] == 5
    assert [item["rating"] for item in body["items"]] == [3, 4]
    last = client.get(list_url(form), params={"page": 3, "page_size": 2}, headers=auth_headers)
    assert len(last.json()["items"]) == 1
    too_big = client.get(list_url(form), params={"page_size": 101}, headers=auth_headers)
    assert too_big.status_code == 422


def test_filter_sentiment(
    client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]
) -> None:
    add_response(db, form, rating=5, label=SentimentLabel.POSITIVE)
    add_response(db, form, rating=1, label=SentimentLabel.NEGATIVE)
    res = client.get(list_url(form), params={"sentiment": "negative"}, headers=auth_headers)
    items = res.json()["items"]
    assert len(items) == 1 and items[0]["rating"] == 1


def test_filter_dates_inclusive(
    client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]
) -> None:
    add_response(db, form, rating=1, submitted_at=datetime(2026, 1, 1, 10, tzinfo=timezone.utc))
    add_response(db, form, rating=2, submitted_at=datetime(2026, 1, 5, 23, 59, tzinfo=timezone.utc))
    add_response(db, form, rating=3, submitted_at=datetime(2026, 1, 6, 0, 1, tzinfo=timezone.utc))
    res = client.get(
        list_url(form),
        params={"date_from": "2026-01-02", "date_to": "2026-01-05"},
        headers=auth_headers,
    )
    assert [i["rating"] for i in res.json()["items"]] == [2]
    res = client.get(list_url(form), params={"date_from": "2026-01-05"}, headers=auth_headers)
    assert [i["rating"] for i in res.json()["items"]] == [3, 2]
    res = client.get(list_url(form), params={"date_to": "2026-01-01"}, headers=auth_headers)
    assert [i["rating"] for i in res.json()["items"]] == [1]


def test_filter_min_rating(
    client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]
) -> None:
    add_response(db, form, rating=2)
    add_response(db, form, rating=4)
    add_response(db, form, rating=5)
    add_response(db, form, nps=10)  # no rating -> excluded
    res = client.get(list_url(form), params={"min_rating": 4}, headers=auth_headers)
    assert sorted(i["rating"] for i in res.json()["items"]) == [4, 5]
    assert (
        client.get(list_url(form), params={"min_rating": 6}, headers=auth_headers).status_code
        == 422
    )


def test_filter_search(
    client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]
) -> None:
    add_response(db, form, rating=1, text="The WAIT time was awful")
    add_response(db, form, rating=5, text="Great coffee")
    add_response(db, form, rating=3, text="100% fine")
    res = client.get(list_url(form), params={"q": "wait"}, headers=auth_headers)
    assert [i["rating"] for i in res.json()["items"]] == [1]
    res = client.get(list_url(form), params={"q": "%"}, headers=auth_headers)
    assert [i["rating"] for i in res.json()["items"]] == [3]
    res = client.get(list_url(form), params={"q": "food"}, headers=auth_headers)  # choice only
    assert res.json()["total"] == 0


def test_list_requires_auth(client: TestClient, form: Form) -> None:
    assert client.get(list_url(form)).status_code == 401


def test_list_other_users_form_404(
    client: TestClient, form: Form, other_auth_headers: dict[str, str]
) -> None:
    assert client.get(list_url(form), headers=other_auth_headers).status_code == 404


# ---------------------------------------------------------------- detail / delete / analyze


def test_detail(client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]) -> None:
    response = add_response(db, form, rating=4, nps=8, text="Nice", label=SentimentLabel.POSITIVE)
    res = client.get(f"/api/v1/responses/{response.id}", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["key_topics"] == ["food"]
    assert body["sentiment_score"] == 0.8
    assert [a["question_label"] for a in body["answers"]] == ["Rating", "NPS", "Comments", "Liked"]
    assert body["answers"][3]["value_choices"] == ["Food"]
    assert body["answers"][0]["question_type"] == "rating"


def test_detail_other_user_404(
    client: TestClient, db: Session, form: Form, other_auth_headers: dict[str, str]
) -> None:
    response = add_response(db, form, rating=4)
    url = f"/api/v1/responses/{response.id}"
    assert client.get(url, headers=other_auth_headers).status_code == 404
    assert client.delete(url, headers=other_auth_headers).status_code == 404
    assert client.post(f"{url}/analyze", headers=other_auth_headers).status_code == 404
    assert db.get(Response, response.id) is not None


def test_detail_unknown_404(client: TestClient, auth_headers: dict[str, str]) -> None:
    assert client.get("/api/v1/responses/9999", headers=auth_headers).status_code == 404


def test_delete(client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]) -> None:
    response_id = add_response(db, form, rating=4, text="bye").id
    res = client.delete(f"/api/v1/responses/{response_id}", headers=auth_headers)
    assert res.status_code == 204
    db.expunge_all()
    assert db.get(Response, response_id) is None
    assert db.scalars(select(Answer).where(Answer.response_id == response_id)).first() is None


def test_analyze_resets_and_requeues(
    client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]
) -> None:
    response = add_response(db, form, rating=5, text="Great", label=SentimentLabel.POSITIVE)
    res = client.post(f"/api/v1/responses/{response.id}/analyze", headers=auth_headers)
    assert res.status_code == 202
    body = res.json()
    assert body["sentiment_status"] == "pending"
    assert body["sentiment_summary"] is None
    assert body["key_topics"] is None
    # The background task ran (no API key in tests -> skipped with rating-derived label).
    db.expire_all()
    stored = db.get(Response, response.id)
    assert stored is not None
    assert stored.sentiment_status != SentimentStatus.PENDING
    assert stored.sentiment_summary is None


def test_analyze_fresh_pending_returns_409(
    client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]
) -> None:
    """A just-submitted response still has its submit-time analysis queued."""
    response = add_response(db, form, rating=4, text="Hi", status=SentimentStatus.PENDING)
    res = client.post(f"/api/v1/responses/{response.id}/analyze", headers=auth_headers)
    assert res.status_code == 409
    assert res.json() == {"detail": "Analysis already in progress"}
    db.expire_all()
    stored = db.get(Response, response.id)
    assert stored is not None and stored.sentiment_status == SentimentStatus.PENDING


def test_analyze_stuck_pending_is_allowed(
    client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]
) -> None:
    """Pending for more than 5 minutes = the task was lost, so re-analyze may proceed."""
    old = datetime.now(timezone.utc) - timedelta(minutes=10)
    response = add_response(db, form, rating=2, status=SentimentStatus.PENDING, submitted_at=old)
    res = client.post(f"/api/v1/responses/{response.id}/analyze", headers=auth_headers)
    assert res.status_code == 202


def test_analyze_while_running_in_process_returns_409(
    client: TestClient,
    db: Session,
    form: Form,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    old = datetime.now(timezone.utc) - timedelta(minutes=10)
    response = add_response(db, form, rating=2, status=SentimentStatus.PENDING, submitted_at=old)
    monkeypatch.setattr(tasks, "_in_flight", {response.id})
    res = client.post(f"/api/v1/responses/{response.id}/analyze", headers=auth_headers)
    assert res.status_code == 409


def test_analyze_rate_limited(
    client: TestClient, db: Session, form: Form, auth_headers: dict[str, str]
) -> None:
    response = add_response(db, form, rating=3)
    limiter.enabled = True
    try:
        url = f"/api/v1/responses/{response.id}/analyze"
        for _ in range(5):
            assert client.post(url, headers=auth_headers).status_code == 202
        assert client.post(url, headers=auth_headers).status_code == 429
    finally:
        limiter.enabled = False
