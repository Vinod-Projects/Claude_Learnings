"""Tests for the Forms module: CRUD, templates, validation, ownership, archiving, list counts."""

from datetime import datetime, timedelta, timezone
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, select
from sqlalchemy.orm import Session

from app.exceptions import NotFoundError
from app.models import Answer, Form, Question, Response, User
from app.services.form_service import get_owned_form
from app.services.form_templates import TEMPLATE_NAMES

API = "/api/v1/forms"

Json = dict[str, Any]


def q(type_: str = "rating", label: str = "How was it?", **extra: Any) -> Json:
    return {"type": type_, "label": label, **extra}


def create_form(client: TestClient, headers: dict[str, str], **body: Any) -> Json:
    body.setdefault("title", "My form")
    res = client.post(API, json=body, headers=headers)
    assert res.status_code == 201, res.text
    data: Json = res.json()
    return data


def update_body(form: Json, questions: list[Json], **overrides: Any) -> Json:
    body = {
        "title": form["title"],
        "description": form["description"],
        "thank_you_message": form["thank_you_message"],
        "is_active": form["is_active"],
        "collect_contact": form["collect_contact"],
        "questions": questions,
    }
    body.update(overrides)
    return body


def add_response(db: Session, form_id: int, question_id: int, minutes_ago: int = 0) -> Response:
    response = Response(
        form_id=form_id,
        submitted_at=datetime.now(timezone.utc) - timedelta(minutes=minutes_ago),
    )
    response.answers = [Answer(question_id=question_id, value_number=4)]
    db.add(response)
    db.commit()
    return response


# --------------------------------------------------------------------------- auth


def test_requires_auth(client: TestClient) -> None:
    assert client.get(API).status_code == 401
    assert client.post(API, json={"title": "x"}).status_code == 401


# --------------------------------------------------------------------------- create / get


def test_create_blank_form_defaults(client: TestClient, auth_headers: dict[str, str]) -> None:
    form = create_form(client, auth_headers, title="  Cafe feedback  ")
    assert form["title"] == "Cafe feedback"
    assert form["description"] is None
    assert form["thank_you_message"] == "Thank you for your feedback!"
    assert form["is_active"] is True
    assert form["collect_contact"] is False
    assert len(form["public_id"]) == 10
    assert len(form["questions"]) == 1
    assert form["questions"][0]["type"] == "rating"
    assert form["questions"][0]["position"] == 0


@pytest.mark.parametrize("template", TEMPLATE_NAMES)
def test_create_from_each_template(
    client: TestClient, auth_headers: dict[str, str], template: str
) -> None:
    form = create_form(client, auth_headers, template=template)
    questions = form["questions"]
    if template == "blank":
        assert len(questions) == 1
    else:
        assert 3 <= len(questions) <= 6
    assert [x["position"] for x in questions] == list(range(len(questions)))
    for question in questions:
        if question["type"] in ("single_choice", "multi_choice"):
            assert 2 <= len(question["options"]) <= 10
        else:
            assert question["options"] is None


def test_restaurant_template_contents(client: TestClient, auth_headers: dict[str, str]) -> None:
    form = create_form(client, auth_headers, template="restaurant")
    types = [x["type"] for x in form["questions"]]
    assert "rating" in types and "nps" in types and "single_choice" in types
    labels = [x["label"] for x in form["questions"]]
    assert "What did you enjoy most?" in labels
    assert "What could we improve?" in labels


def test_create_with_explicit_questions_overrides_template(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    form = create_form(
        client,
        auth_headers,
        title="Custom",
        description="  Tell us  ",
        collect_contact=True,
        thank_you_message="Cheers!",
        template="restaurant",
        questions=[
            q("short_text", "  Your name  ", help_text="   "),
            q("multi_choice", "Pick", options=[" A ", "B"], required=True),
        ],
    )
    assert form["description"] == "Tell us"
    assert form["collect_contact"] is True
    assert form["thank_you_message"] == "Cheers!"
    first, second = form["questions"]
    assert first["label"] == "Your name"
    assert first["help_text"] is None
    assert second["options"] == ["A", "B"]
    assert second["required"] is True


def test_get_form(client: TestClient, auth_headers: dict[str, str]) -> None:
    created = create_form(client, auth_headers, template="retail")
    res = client.get(f"{API}/{created['id']}", headers=auth_headers)
    assert res.status_code == 200
    assert res.json() == created


def test_get_unknown_form_404(client: TestClient, auth_headers: dict[str, str]) -> None:
    assert client.get(f"{API}/9999", headers=auth_headers).status_code == 404


# --------------------------------------------------------------------------- validation


@pytest.mark.parametrize(
    "body",
    [
        {"title": ""},
        {"title": "   "},
        {"title": "x" * 121},
        {"title": "ok", "description": "x" * 501},
        {"title": "ok", "thank_you_message": "x" * 301},
        {"title": "ok", "template": "unknown"},
        {"title": "ok", "questions": []},
        {"title": "ok", "questions": [q() for _ in range(21)]},
        {"title": "ok", "questions": [q(label="")]},
        {"title": "ok", "questions": [q(label="x" * 201)]},
        {"title": "ok", "questions": [q("bogus")]},
        {"title": "ok", "questions": [q("single_choice")]},
        {"title": "ok", "questions": [q("single_choice", options=["only one"])]},
        {"title": "ok", "questions": [q("multi_choice", options=[str(i) for i in range(11)])]},
        {"title": "ok", "questions": [q("single_choice", options=["a", ""])]},
        {"title": "ok", "questions": [q("single_choice", options=["a", "x" * 101])]},
        {"title": "ok", "questions": [q("single_choice", options=["a", "A"])]},
        {"title": "ok", "questions": [q("rating", options=["a", "b"])]},
        {"title": "ok", "questions": [q("short_text", options=[])]},
    ],
)
def test_create_validation_errors(
    client: TestClient, auth_headers: dict[str, str], body: Json
) -> None:
    res = client.post(API, json=body, headers=auth_headers)
    assert res.status_code == 422, res.text


def test_twenty_questions_allowed(client: TestClient, auth_headers: dict[str, str]) -> None:
    form = create_form(client, auth_headers, questions=[q() for _ in range(20)])
    assert len(form["questions"]) == 20


def test_update_validation_errors(client: TestClient, auth_headers: dict[str, str]) -> None:
    form = create_form(client, auth_headers)
    url = f"{API}/{form['id']}"
    assert client.put(url, json=update_body(form, []), headers=auth_headers).status_code == 422
    missing_questions = update_body(form, [q()])
    del missing_questions["questions"]
    assert client.put(url, json=missing_questions, headers=auth_headers).status_code == 422
    qid = form["questions"][0]["id"]
    dupes = update_body(form, [q(id=qid), q(id=qid)])
    assert client.put(url, json=dupes, headers=auth_headers).status_code == 422


# --------------------------------------------------------------------------- update


def test_update_fields_and_replace_questions(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    form = create_form(client, auth_headers, template="restaurant")
    original = form["questions"]
    kept_a, kept_b = original[0], original[2]
    body = update_body(
        form,
        [
            {**kept_b, "label": "Visit type?", "options": ["Dine-in", "Takeaway"]},
            q("long_text", "New question", position=99),
            {**kept_a, "required": False},
        ],
        title="Renamed",
        description="Desc",
        thank_you_message="Thanks!",
        is_active=False,
        collect_contact=True,
    )
    res = client.put(f"{API}/{form['id']}", json=body, headers=auth_headers)
    assert res.status_code == 200, res.text
    updated = res.json()
    assert updated["title"] == "Renamed"
    assert updated["description"] == "Desc"
    assert updated["thank_you_message"] == "Thanks!"
    assert updated["is_active"] is False
    assert updated["collect_contact"] is True
    questions = updated["questions"]
    assert [x["position"] for x in questions] == [0, 1, 2]
    assert questions[0]["id"] == kept_b["id"]
    assert questions[0]["label"] == "Visit type?"
    assert questions[0]["options"] == ["Dine-in", "Takeaway"]
    assert questions[1]["label"] == "New question"
    assert questions[1]["id"] not in {x["id"] for x in original}
    assert questions[2]["id"] == kept_a["id"]
    assert questions[2]["required"] is False

    # Persisted.
    again = client.get(f"{API}/{form['id']}", headers=auth_headers).json()
    assert again["questions"] == questions


def test_update_ignores_foreign_question_ids(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    form_a = create_form(client, auth_headers, title="A")
    form_b = create_form(client, auth_headers, title="B")
    foreign_id = form_b["questions"][0]["id"]
    res = client.put(
        f"{API}/{form_a['id']}",
        json=update_body(form_a, [q(id=foreign_id, label="Hijack")]),
        headers=auth_headers,
    )
    assert res.status_code == 200
    assert res.json()["questions"][0]["id"] != foreign_id
    b_after = client.get(f"{API}/{form_b['id']}", headers=auth_headers).json()
    assert b_after["questions"] == form_b["questions"]


def test_removed_question_without_answers_is_deleted(
    client: TestClient, auth_headers: dict[str, str], db: Session
) -> None:
    form = create_form(client, auth_headers, template="service")
    removed = form["questions"][1]
    kept = [x for x in form["questions"] if x["id"] != removed["id"]]
    res = client.put(f"{API}/{form['id']}", json=update_body(form, kept), headers=auth_headers)
    assert res.status_code == 200
    assert db.get(Question, removed["id"]) is None


def test_removed_question_with_answers_is_archived(
    client: TestClient, auth_headers: dict[str, str], db: Session
) -> None:
    form = create_form(client, auth_headers, template="service")
    removed = form["questions"][0]
    add_response(db, form["id"], removed["id"])
    kept = form["questions"][1:]
    res = client.put(f"{API}/{form['id']}", json=update_body(form, kept), headers=auth_headers)
    assert res.status_code == 200, res.text
    assert removed["id"] not in {x["id"] for x in res.json()["questions"]}

    db.expire_all()
    archived = db.get(Question, removed["id"])
    assert archived is not None and archived.is_archived is True
    answer = db.scalar(select(Answer).where(Answer.question_id == removed["id"]))
    assert answer is not None

    # Archived questions are hidden in get, list counts and duplicates.
    got = client.get(f"{API}/{form['id']}", headers=auth_headers).json()
    assert len(got["questions"]) == len(kept)
    summary = client.get(API, headers=auth_headers).json()[0]
    assert summary["question_count"] == len(kept)
    dup = client.post(f"{API}/{form['id']}/duplicate", headers=auth_headers).json()
    assert [x["label"] for x in dup["questions"]] == [x["label"] for x in kept]

    # The form (with archived question + answers) can still be deleted.
    assert client.delete(f"{API}/{form['id']}", headers=auth_headers).status_code == 204
    db.expire_all()
    assert db.get(Question, removed["id"]) is None


def test_type_change_on_answered_question_archives_old(
    client: TestClient, auth_headers: dict[str, str], db: Session
) -> None:
    form = create_form(client, auth_headers)
    question = form["questions"][0]
    add_response(db, form["id"], question["id"])
    body = update_body(form, [{**question, "type": "nps"}])
    res = client.put(f"{API}/{form['id']}", json=body, headers=auth_headers)
    assert res.status_code == 200
    new_q = res.json()["questions"][0]
    assert new_q["type"] == "nps"
    assert new_q["id"] != question["id"]
    db.expire_all()
    old = db.get(Question, question["id"])
    assert old is not None and old.is_archived and old.type.value == "rating"


def test_update_unknown_form_404(client: TestClient, auth_headers: dict[str, str]) -> None:
    form = create_form(client, auth_headers)
    res = client.put(f"{API}/9999", json=update_body(form, [q()]), headers=auth_headers)
    assert res.status_code == 404


# --------------------------------------------------------------------------- delete / duplicate


def test_delete_form_with_responses(
    client: TestClient, auth_headers: dict[str, str], db: Session
) -> None:
    form = create_form(client, auth_headers, template="event")
    response_id = add_response(db, form["id"], form["questions"][0]["id"]).id
    res = client.delete(f"{API}/{form['id']}", headers=auth_headers)
    assert res.status_code == 204
    assert res.content == b""
    db.expire_all()
    assert db.get(Form, form["id"]) is None
    assert db.get(Response, response_id) is None
    assert db.scalars(select(Answer)).all() == []
    assert client.get(f"{API}/{form['id']}", headers=auth_headers).status_code == 404


def test_duplicate_form(client: TestClient, auth_headers: dict[str, str]) -> None:
    form = create_form(
        client, auth_headers, title="Survey", template="retail", collect_contact=True
    )
    res = client.post(f"{API}/{form['id']}/duplicate", headers=auth_headers)
    assert res.status_code == 201
    dup = res.json()
    assert dup["id"] != form["id"]
    assert dup["title"] == "Survey (copy)"
    assert dup["public_id"] != form["public_id"]
    assert dup["collect_contact"] is True
    assert len(dup["questions"]) == len(form["questions"])
    for a, b in zip(dup["questions"], form["questions"], strict=True):
        assert a["id"] != b["id"]
        assert {k: v for k, v in a.items() if k != "id"} == {
            k: v for k, v in b.items() if k != "id"
        }


def test_duplicate_long_title_is_truncated(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    form = create_form(client, auth_headers, title="x" * 120)
    dup = client.post(f"{API}/{form['id']}/duplicate", headers=auth_headers).json()
    assert len(dup["title"]) == 120
    assert dup["title"].endswith(" (copy)")


# --------------------------------------------------------------------------- list


def test_list_empty(client: TestClient, auth_headers: dict[str, str]) -> None:
    res = client.get(API, headers=auth_headers)
    assert res.status_code == 200
    assert res.json() == []


def test_list_counts_and_order(
    client: TestClient, auth_headers: dict[str, str], db: Session
) -> None:
    first = create_form(client, auth_headers, title="First", template="restaurant")
    second = create_form(client, auth_headers, title="Second")
    qid = first["questions"][0]["id"]
    add_response(db, first["id"], qid, minutes_ago=30)
    latest = add_response(db, first["id"], qid, minutes_ago=5)

    items = client.get(API, headers=auth_headers).json()
    assert [x["id"] for x in items] == [second["id"], first["id"]]
    s_second, s_first = items
    assert s_second["question_count"] == 1
    assert s_second["response_count"] == 0
    assert s_second["last_response_at"] is None
    assert s_first["question_count"] == len(first["questions"])
    assert s_first["response_count"] == 2
    last = datetime.fromisoformat(s_first["last_response_at"])
    assert last.tzinfo is not None
    assert abs((last - latest.submitted_at).total_seconds()) < 1
    assert set(s_first) == {
        "id",
        "public_id",
        "title",
        "is_active",
        "created_at",
        "updated_at",
        "question_count",
        "response_count",
        "last_response_at",
    }


def test_list_aggregates_are_scoped_to_current_user(
    client: TestClient,
    auth_headers: dict[str, str],
    other_auth_headers: dict[str, str],
    db: Session,
) -> None:
    mine = create_form(client, auth_headers, title="Mine")
    theirs = create_form(client, other_auth_headers, title="Theirs", template="restaurant")
    add_response(db, mine["id"], mine["questions"][0]["id"])
    for _ in range(3):
        add_response(db, theirs["id"], theirs["questions"][0]["id"])

    statements: list[str] = []

    def capture(_conn: Any, _cursor: Any, statement: str, *_args: Any) -> None:
        if "count(" in statement.lower():
            statements.append(statement)

    engine = db.get_bind()
    event.listen(engine, "before_cursor_execute", capture)
    try:
        items = client.get(API, headers=auth_headers).json()
    finally:
        event.remove(engine, "before_cursor_execute", capture)

    assert [(x["title"], x["question_count"], x["response_count"]) for x in items] == [
        ("Mine", 1, 1)
    ]
    # Main query + both aggregate subqueries filter on the owner.
    assert len(statements) == 1
    assert statements[0].count("forms.user_id = ") >= 3


# --------------------------------------------------------------------------- ownership


def test_other_user_cannot_access_form(
    client: TestClient,
    auth_headers: dict[str, str],
    other_auth_headers: dict[str, str],
) -> None:
    form = create_form(client, auth_headers)
    url = f"{API}/{form['id']}"
    assert client.get(url, headers=other_auth_headers).status_code == 404
    assert (
        client.put(url, json=update_body(form, [q()]), headers=other_auth_headers).status_code
        == 404
    )
    assert client.delete(url, headers=other_auth_headers).status_code == 404
    assert client.post(f"{url}/duplicate", headers=other_auth_headers).status_code == 404
    assert client.get(API, headers=other_auth_headers).json() == []
    # Owner's form is untouched.
    assert client.get(url, headers=auth_headers).json() == form


def test_get_owned_form_helper(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    user: User,
    other_user: User,
) -> None:
    form = create_form(client, auth_headers)
    assert get_owned_form(db, form["id"], user.id).id == form["id"]
    with pytest.raises(NotFoundError):
        get_owned_form(db, form["id"], other_user.id)
    with pytest.raises(NotFoundError):
        get_owned_form(db, 424242, user.id)
