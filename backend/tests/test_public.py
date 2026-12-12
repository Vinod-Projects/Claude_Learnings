"""Tests for the public form + submission endpoints."""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Answer, Form, Question, QuestionType, Response, SentimentStatus, User
from app.rate_limit import limiter

API = "/api/v1/public/forms"


def make_form(
    db: Session,
    user: User,
    *,
    is_active: bool = True,
    collect_contact: bool = False,
    required: bool = True,
) -> Form:
    form = Form(
        user_id=user.id,
        title="Cafe feedback",
        description="Tell us",
        thank_you_message="Cheers!",
        is_active=is_active,
        collect_contact=collect_contact,
    )
    form.questions = [
        Question(position=0, type=QuestionType.RATING, label="Rate us", required=required),
        Question(position=1, type=QuestionType.NPS, label="Recommend?", required=False),
        Question(position=2, type=QuestionType.SHORT_TEXT, label="Name a dish"),
        Question(position=3, type=QuestionType.LONG_TEXT, label="Comments"),
        Question(
            position=4,
            type=QuestionType.SINGLE_CHOICE,
            label="Visit type",
            options=["Dine in", "Takeaway"],
        ),
        Question(
            position=5,
            type=QuestionType.MULTI_CHOICE,
            label="Liked",
            options=["Food", "Staff", "Price"],
        ),
        Question(position=6, type=QuestionType.SHORT_TEXT, label="Old", is_archived=True),
    ]
    db.add(form)
    db.commit()
    return form


def qid(form: Form, qtype: QuestionType) -> int:
    return next(q.id for q in form.questions if q.type == qtype and not q.is_archived)


def full_answers(form: Form) -> list[dict[str, Any]]:
    return [
        {"question_id": qid(form, QuestionType.RATING), "value_number": 5},
        {"question_id": qid(form, QuestionType.NPS), "value_number": 9},
        {"question_id": qid(form, QuestionType.SHORT_TEXT), "value_text": "Pasta"},
        {"question_id": qid(form, QuestionType.LONG_TEXT), "value_text": "Lovely staff, slow food"},
        {"question_id": qid(form, QuestionType.SINGLE_CHOICE), "value_choices": ["Dine in"]},
        {"question_id": qid(form, QuestionType.MULTI_CHOICE), "value_choices": ["Food", "Staff"]},
    ]


@pytest.fixture()
def form(db: Session, user: User) -> Form:
    return make_form(db, user)


def submit(client: TestClient, form: Form, body: dict[str, Any]) -> Any:
    return client.post(f"{API}/{form.public_id}/responses", json=body)


# ---------------------------------------------------------------- fetch


def test_get_public_form(client: TestClient, form: Form) -> None:
    res = client.get(f"{API}/{form.public_id}")
    assert res.status_code == 200
    body = res.json()
    assert body["title"] == "Cafe feedback"
    assert body["collect_contact"] is False
    assert [q["position"] for q in body["questions"]] == [0, 1, 2, 3, 4, 5]
    assert "Old" not in [q["label"] for q in body["questions"]]
    assert "id" not in body and "user_id" not in body


def test_get_unknown_form_404(client: TestClient) -> None:
    assert client.get(f"{API}/doesnotexist").status_code == 404


def test_inactive_form_410(client: TestClient, db: Session, user: User) -> None:
    form = make_form(db, user, is_active=False)
    res = client.get(f"{API}/{form.public_id}")
    assert res.status_code == 410
    assert "no longer" in res.json()["detail"]
    assert submit(client, form, {"answers": full_answers(form)}).status_code == 410


# ---------------------------------------------------------------- submit


def test_submit_all_question_types(client: TestClient, db: Session, form: Form) -> None:
    res = submit(client, form, {"answers": full_answers(form), "source": "qr"})
    assert res.status_code == 201, res.text
    assert res.json() == {"thank_you_message": "Cheers!"}

    response = db.scalars(select(Response)).one()
    assert response.source.value == "qr"
    answers = {a.question_id: a for a in db.scalars(select(Answer)).all()}
    assert len(answers) == 6
    assert answers[qid(form, QuestionType.RATING)].value_number == 5
    assert answers[qid(form, QuestionType.NPS)].value_number == 9
    assert answers[qid(form, QuestionType.SHORT_TEXT)].value_text == "Pasta"
    assert answers[qid(form, QuestionType.SINGLE_CHOICE)].value_choices == ["Dine in"]
    assert answers[qid(form, QuestionType.MULTI_CHOICE)].value_choices == ["Food", "Staff"]


def test_source_defaults_to_link(client: TestClient, db: Session, form: Form) -> None:
    rating = qid(form, QuestionType.RATING)
    assert (
        submit(client, form, {"answers": [{"question_id": rating, "value_number": 3}]}).status_code
        == 201
    )
    assert db.scalars(select(Response)).one().source.value == "link"


def test_blank_optional_answers_not_stored(client: TestClient, db: Session, form: Form) -> None:
    body = {
        "answers": [
            {"question_id": qid(form, QuestionType.RATING), "value_number": 4},
            {"question_id": qid(form, QuestionType.SHORT_TEXT), "value_text": "   "},
            {"question_id": qid(form, QuestionType.MULTI_CHOICE), "value_choices": []},
        ]
    }
    assert submit(client, form, body).status_code == 201
    assert len(db.scalars(select(Answer)).all()) == 1


def test_background_task_runs(client: TestClient, db: Session, form: Form) -> None:
    assert submit(client, form, {"answers": full_answers(form)}).status_code == 201
    response = db.scalars(select(Response)).one()
    db.refresh(response)
    assert response.sentiment_status != SentimentStatus.PENDING


@pytest.mark.parametrize(
    ("qtype", "answer", "fragment"),
    [
        (QuestionType.RATING, {"value_number": 0}, "between 1 and 5"),
        (QuestionType.RATING, {"value_number": 6}, "between 1 and 5"),
        (QuestionType.RATING, {"value_text": "5"}, "expects a number"),
        (QuestionType.NPS, {"value_number": 11}, "between 0 and 10"),
        (QuestionType.NPS, {"value_number": -1}, "between 0 and 10"),
        (QuestionType.SHORT_TEXT, {"value_text": "x" * 201}, "at most 200"),
        (QuestionType.SHORT_TEXT, {"value_number": 3}, "expects text"),
        (QuestionType.LONG_TEXT, {"value_text": "x" * 2001}, "at most 2000"),
        (QuestionType.SINGLE_CHOICE, {"value_choices": ["Nope"]}, "unknown option"),
        (QuestionType.SINGLE_CHOICE, {"value_choices": ["Dine in", "Takeaway"]}, "exactly one"),
        (QuestionType.SINGLE_CHOICE, {"value_text": "Dine in"}, "expects a choice"),
        (QuestionType.MULTI_CHOICE, {"value_choices": ["Food", "Food"]}, "duplicate"),
        (QuestionType.MULTI_CHOICE, {"value_choices": ["Food", "Wine"]}, "unknown option"),
    ],
)
def test_invalid_answer_422(
    client: TestClient,
    db: Session,
    form: Form,
    qtype: QuestionType,
    answer: dict[str, Any],
    fragment: str,
) -> None:
    answers = [a for a in full_answers(form) if a["question_id"] != qid(form, qtype)]
    answers.append({"question_id": qid(form, qtype), **answer})
    res = submit(client, form, {"answers": answers})
    assert res.status_code == 422
    assert fragment in res.json()["detail"]
    assert db.scalars(select(Response)).first() is None


def test_long_text_at_limit_ok(client: TestClient, form: Form) -> None:
    answers = [
        a for a in full_answers(form) if a["question_id"] != qid(form, QuestionType.LONG_TEXT)
    ]
    answers.append({"question_id": qid(form, QuestionType.LONG_TEXT), "value_text": "x" * 2000})
    assert submit(client, form, {"answers": answers}).status_code == 201


def test_missing_required_422(client: TestClient, form: Form) -> None:
    answers = [a for a in full_answers(form) if a["question_id"] != qid(form, QuestionType.RATING)]
    res = submit(client, form, {"answers": answers})
    assert res.status_code == 422
    assert "required" in res.json()["detail"]


def test_empty_submission_422(client: TestClient, db: Session, user: User) -> None:
    form = make_form(db, user, required=False)
    assert submit(client, form, {"answers": []}).status_code == 422


def test_unknown_question_422(client: TestClient, db: Session, user: User, form: Form) -> None:
    other = make_form(db, user)
    answers = full_answers(form) + [
        {"question_id": qid(other, QuestionType.NPS), "value_number": 5}
    ]
    res = submit(client, form, {"answers": answers})
    assert res.status_code == 422
    assert "unknown question" in res.json()["detail"]


def test_archived_question_422(client: TestClient, form: Form) -> None:
    archived = next(q.id for q in form.questions if q.is_archived)
    answers = full_answers(form) + [{"question_id": archived, "value_text": "hi"}]
    assert submit(client, form, {"answers": answers}).status_code == 422


def test_duplicate_question_422(client: TestClient, form: Form) -> None:
    answers = full_answers(form) + [
        {"question_id": qid(form, QuestionType.RATING), "value_number": 2}
    ]
    res = submit(client, form, {"answers": answers})
    assert res.status_code == 422
    assert "only once" in res.json()["detail"]


def test_non_integer_number_422(client: TestClient, form: Form) -> None:
    answers = [{"question_id": qid(form, QuestionType.RATING), "value_number": 4.5}]
    assert submit(client, form, {"answers": answers}).status_code == 422


# ---------------------------------------------------------------- honeypot / contact / ip


def test_honeypot_returns_201_without_storing(client: TestClient, db: Session, form: Form) -> None:
    res = submit(client, form, {"answers": full_answers(form), "website": "http://spam"})
    assert res.status_code == 201
    assert res.json()["thank_you_message"] == "Cheers!"
    assert db.scalars(select(Response)).first() is None


def test_contact_ignored_when_not_collected(client: TestClient, db: Session, form: Form) -> None:
    body = {
        "answers": full_answers(form),
        "respondent_name": "Ann",
        "respondent_email": "ann@example.com",
    }
    assert submit(client, form, body).status_code == 201
    response = db.scalars(select(Response)).one()
    assert response.respondent_name is None
    assert response.respondent_email is None


def test_contact_stored_when_collected(client: TestClient, db: Session, user: User) -> None:
    form = make_form(db, user, collect_contact=True)
    body = {
        "answers": full_answers(form),
        "respondent_name": " Ann ",
        "respondent_email": "ann@example.com",
    }
    assert submit(client, form, body).status_code == 201
    response = db.scalars(select(Response)).one()
    assert response.respondent_name == "Ann"
    assert response.respondent_email == "ann@example.com"


def test_invalid_email_422(client: TestClient, db: Session, user: User) -> None:
    form = make_form(db, user, collect_contact=True)
    body = {"answers": full_answers(form), "respondent_email": "not-an-email"}
    assert submit(client, form, body).status_code == 422


def test_ip_is_hashed(client: TestClient, db: Session, form: Form) -> None:
    assert submit(client, form, {"answers": full_answers(form)}).status_code == 201
    response = db.scalars(select(Response)).one()
    assert response.ip_hash is not None
    assert len(response.ip_hash) == 64
    assert "testclient" not in response.ip_hash
    import hashlib

    expected = hashlib.sha256((settings.IP_HASH_SALT + "testclient").encode()).hexdigest()
    assert response.ip_hash == expected


# ---------------------------------------------------------------- rate limit


def test_rate_limit_per_form(client: TestClient, db: Session, user: User, form: Form) -> None:
    other = make_form(db, user)
    limiter.enabled = True
    try:
        body = {"answers": [{"question_id": qid(form, QuestionType.RATING), "value_number": 4}]}
        for _ in range(10):
            assert submit(client, form, body).status_code == 201
        assert submit(client, form, body).status_code == 429
        # A different form has its own budget.
        other_body = {
            "answers": [{"question_id": qid(other, QuestionType.RATING), "value_number": 4}]
        }
        assert submit(client, other, other_body).status_code == 201
    finally:
        limiter.enabled = False
