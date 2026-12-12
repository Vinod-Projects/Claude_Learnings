"""End-to-end owner journey across every module (auth -> forms -> share -> collect ->
sentiment -> analytics -> pause/duplicate/delete), plus a second user who must not see
any of it.

Claude is never called: ``sentiment_service.classify`` is replaced by a deterministic
fake keyed on the feedback text, and ``ANTHROPIC_API_KEY`` is set to a dummy so the
background task takes the classify path (not the "no key" skip path).
"""

from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Answer, Response, User
from app.schemas.sentiment import SentimentResult
from app.services import sentiment_service

API = "/api/v1"

# Keyword in the feedback text -> what the fake Claude returns.
FAKE_RESULTS: dict[str, SentimentResult] = {
    "lovely": SentimentResult(
        label="positive",
        score=0.9,
        summary="The customer loved the food and the staff.",
        topics=["food quality", "staff friendliness"],
    ),
    "cold": SentimentResult(
        label="negative",
        score=-0.8,
        summary="The customer waited too long and the food was cold.",
        topics=["wait time", "food quality"],
    ),
    "slow": SentimentResult(
        label="mixed",
        score=0.1,
        summary="The customer liked the food but found the service slow.",
        topics=["food quality", "wait time"],
    ),
}


class FakeClaude:
    """Stand-in for ``sentiment_service.classify`` that records its calls."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, str]] = []

    async def __call__(self, feedback_text: str, rating_context: str) -> SentimentResult | None:
        self.calls.append((feedback_text, rating_context))
        lowered = feedback_text.lower()
        for keyword, result in FAKE_RESULTS.items():
            if keyword in lowered:
                return result
        return None  # behaves like a refusal


@pytest.fixture()
def fake_claude(monkeypatch: pytest.MonkeyPatch) -> FakeClaude:
    fake = FakeClaude()
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", "sk-ant-test-dummy")
    monkeypatch.setattr(sentiment_service, "classify", fake)
    return fake


def _q(form: dict[str, Any], label_start: str) -> dict[str, Any]:
    matches = [q for q in form["questions"] if q["label"].startswith(label_start)]
    assert len(matches) == 1, (label_start, form["questions"])
    return matches[0]


def _as_input(question: dict[str, Any]) -> dict[str, Any]:
    return {k: question[k] for k in ("id", "type", "label", "help_text", "required", "options")}


def _update_body(form: dict[str, Any], **overrides: Any) -> dict[str, Any]:
    body = {
        "title": form["title"],
        "description": form["description"],
        "thank_you_message": form["thank_you_message"],
        "is_active": form["is_active"],
        "collect_contact": form["collect_contact"],
        "questions": [_as_input(q) for q in form["questions"]],
    }
    body.update(overrides)
    return body


def test_full_owner_journey(
    client: TestClient,
    db: Session,
    fake_claude: FakeClaude,
    make_user: Callable[[str], tuple[User, dict[str, str]]],
) -> None:
    today = datetime.now(timezone.utc).date()

    # ------------------------------------------------------------------ register
    res = client.post(
        f"{API}/auth/register",
        json={"email": "chef@example.com", "password": "s3cret-pass", "full_name": "Chef"},
    )
    assert res.status_code == 201, res.text
    tokens = res.json()
    assert tokens["token_type"] == "bearer"
    h = {"Authorization": f"Bearer {tokens['access_token']}"}
    assert client.get(f"{API}/auth/me", headers=h).json()["email"] == "chef@example.com"

    # ------------------------------------------------------------------ create from template
    res = client.post(
        f"{API}/forms", json={"title": "Bistro feedback", "template": "restaurant"}, headers=h
    )
    assert res.status_code == 201, res.text
    form = res.json()
    form_id = form["id"]
    assert [q["type"] for q in form["questions"]] == [
        "rating",
        "nps",
        "single_choice",
        "long_text",
        "long_text",
    ]
    assert [q["position"] for q in form["questions"]] == [0, 1, 2, 3, 4]

    # ------------------------------------------------------------------ edit
    rating_q = _q(form, "How would you rate")
    nps_q = _q(form, "How likely")
    dine_q = _q(form, "How did you dine")
    enjoy_q = _q(form, "What did you enjoy")
    improve_q = _q(form, "What could we improve")
    new_multi = {
        "type": "multi_choice",
        "label": "What did you order?",
        "help_text": None,
        "required": False,
        "options": ["Starters", "Mains", "Desserts"],
    }
    # Reorder (NPS first, rating second), drop "enjoy", add a multi-choice question.
    new_order = [
        _as_input(nps_q),
        _as_input(rating_q),
        _as_input(improve_q),
        new_multi,
        _as_input(dine_q),
    ]
    res = client.put(
        f"{API}/forms/{form_id}",
        json=_update_body(form, questions=new_order, collect_contact=True),
        headers=h,
    )
    assert res.status_code == 200, res.text
    form = res.json()
    assert [q["label"] for q in form["questions"]] == [
        nps_q["label"],
        rating_q["label"],
        improve_q["label"],
        "What did you order?",
        dine_q["label"],
    ]
    assert [q["position"] for q in form["questions"]] == [0, 1, 2, 3, 4]
    # Kept questions are updated in place (same ids); the removed one is gone.
    ids = {q["label"]: q["id"] for q in form["questions"]}
    assert ids[rating_q["label"]] == rating_q["id"]
    assert ids[nps_q["label"]] == nps_q["id"]
    assert enjoy_q["id"] not in ids.values()
    multi_q = _q(form, "What did you order?")
    assert multi_q["options"] == ["Starters", "Mains", "Desserts"]
    assert form["collect_contact"] is True
    # The edit is persisted.
    assert client.get(f"{API}/forms/{form_id}", headers=h).json() == form

    # ------------------------------------------------------------------ share + QR
    res = client.get(f"{API}/forms/{form_id}/share", headers=h)
    assert res.status_code == 200, res.text
    share = res.json()
    public_id = form["public_id"]
    assert share["public_url"] == f"{settings.PUBLIC_APP_URL.rstrip('/')}/f/{public_id}"
    png = client.get(share["qr_png_url"], headers=h)
    assert png.status_code == 200
    assert png.headers["content-type"] == "image/png"
    assert png.content.startswith(b"\x89PNG\r\n\x1a\n")
    assert (
        png.headers["content-disposition"] == f'attachment; filename="feedbackhub-{public_id}.png"'
    )
    svg = client.get(share["qr_svg_url"], headers=h)
    assert svg.status_code == 200
    assert svg.headers["content-type"].startswith("image/svg+xml")
    assert b"<svg" in svg.content
    assert (
        svg.headers["content-disposition"] == f'attachment; filename="feedbackhub-{public_id}.svg"'
    )

    # ------------------------------------------------------------------ public form
    res = client.get(f"{API}/public/forms/{public_id}")  # no auth header
    assert res.status_code == 200, res.text
    public = res.json()
    assert set(public) == {"public_id", "title", "description", "collect_contact", "questions"}
    assert public["title"] == "Bistro feedback"
    assert public["collect_contact"] is True
    assert [q["id"] for q in public["questions"]] == [q["id"] for q in form["questions"]]

    # ------------------------------------------------------------------ 4 customer responses
    def submit(body: dict[str, Any]) -> None:
        r = client.post(f"{API}/public/forms/{public_id}/responses", json=body)
        assert r.status_code == 201, r.text
        assert r.json() == {"thank_you_message": form["thank_you_message"]}

    def ans(q: dict[str, Any], **value: Any) -> dict[str, Any]:
        return {"question_id": q["id"], **value}

    # R1: positive text, qr, contact details, multi + single choice
    submit(
        {
            "answers": [
                ans(nps_q, value_number=10),
                ans(rating_q, value_number=5),
                ans(improve_q, value_text="Lovely food and friendly staff, nothing to improve!"),
                ans(multi_q, value_choices=["Mains", "Desserts"]),
                ans(dine_q, value_choices=["Dine-in"]),
            ],
            "respondent_name": "Ana",
            "respondent_email": "ana@example.com",
            "source": "qr",
        }
    )
    # R2: negative text, link
    submit(
        {
            "answers": [
                ans(nps_q, value_number=2),
                ans(rating_q, value_number=1),
                ans(improve_q, value_text="We waited an hour and the food was COLD."),
            ],
            "source": "link",
        }
    )
    # R3: ratings only, qr
    submit(
        {
            "answers": [ans(nps_q, value_number=9), ans(rating_q, value_number=4)],
            "source": "qr",
        }
    )
    # R4: mixed text, default source (link)
    submit(
        {
            "answers": [
                ans(nps_q, value_number=7),
                ans(rating_q, value_number=3),
                ans(improve_q, value_text="Great food but slow service."),
            ]
        }
    )
    # Claude was asked only about the three text responses, with ratings as context.
    assert len(fake_claude.calls) == 3
    feedback, context = fake_claude.calls[0]
    assert "Lovely food" in feedback and "What could we improve?" in feedback
    assert "Rating (1-5)" in context and "Mains, Desserts" in context

    # ------------------------------------------------------------------ list + filters
    def listing(**params: Any) -> dict[str, Any]:
        r = client.get(f"{API}/forms/{form_id}/responses", params=params, headers=h)
        assert r.status_code == 200, r.text
        return r.json()

    page = listing()
    assert page["total"] == 4 and page["page"] == 1 and page["page_size"] == 20
    items = page["items"]
    r4, r3, r2, r1 = items  # newest first
    assert [i["rating"] for i in items] == [3, 4, 1, 5]
    assert [i["nps"] for i in items] == [7, 9, 2, 10]
    assert [i["source"] for i in items] == ["link", "qr", "link", "qr"]
    assert [i["sentiment_status"] for i in items] == [
        "completed",
        "skipped",
        "completed",
        "completed",
    ]
    assert [i["sentiment_label"] for i in items] == ["mixed", "positive", "negative", "positive"]
    assert [i["sentiment_score"] for i in items] == [0.1, None, -0.8, 0.9]
    assert r1["respondent_name"] == "Ana"
    assert r1["excerpt"] == "Lovely food and friendly staff, nothing to improve!"
    assert r3["excerpt"] is None
    assert all(i["form_id"] == form_id and i["form_title"] == "Bistro feedback" for i in items)

    def ids_of(p: dict[str, Any]) -> list[int]:
        return [i["id"] for i in p["items"]]

    assert ids_of(listing(sentiment="positive")) == [r3["id"], r1["id"]]
    assert ids_of(listing(sentiment="negative")) == [r2["id"]]
    assert ids_of(listing(sentiment="mixed")) == [r4["id"]]
    assert listing(sentiment="neutral")["total"] == 0
    assert ids_of(listing(min_rating=4)) == [r3["id"], r1["id"]]
    assert ids_of(listing(min_rating=3)) == [r4["id"], r3["id"], r1["id"]]
    assert ids_of(listing(q="cold")) == [r2["id"]]
    assert ids_of(listing(q="FOOD")) == [r4["id"], r2["id"], r1["id"]]
    assert listing(q="pizza")["total"] == 0
    assert listing(date_from=today.isoformat(), date_to=today.isoformat())["total"] == 4
    assert listing(date_from=(today + timedelta(days=1)).isoformat())["total"] == 0
    assert listing(date_to=(today - timedelta(days=1)).isoformat())["total"] == 0
    combined = listing(sentiment="positive", min_rating=5, q="staff")
    assert ids_of(combined) == [r1["id"]]
    p1 = listing(page=1, page_size=3)
    p2 = listing(page=2, page_size=3)
    assert p1["total"] == p2["total"] == 4
    assert ids_of(p1) + ids_of(p2) == [r4["id"], r3["id"], r2["id"], r1["id"]]

    # ------------------------------------------------------------------ detail
    res = client.get(f"{API}/responses/{r1['id']}", headers=h)
    assert res.status_code == 200, res.text
    d1 = res.json()
    assert d1["sentiment_status"] == "completed"
    assert d1["sentiment_label"] == "positive"
    assert d1["sentiment_score"] == 0.9
    assert d1["sentiment_summary"] == "The customer loved the food and the staff."
    assert d1["key_topics"] == ["food quality", "staff friendliness"]
    assert d1["analyzed_at"] is not None
    assert d1["respondent_email"] == "ana@example.com"
    assert [(a["question_label"], a["question_type"]) for a in d1["answers"]] == [
        (nps_q["label"], "nps"),
        (rating_q["label"], "rating"),
        (improve_q["label"], "long_text"),
        ("What did you order?", "multi_choice"),
        (dine_q["label"], "single_choice"),
    ]
    assert d1["answers"][3]["value_choices"] == ["Mains", "Desserts"]

    d3 = client.get(f"{API}/responses/{r3['id']}", headers=h).json()
    assert d3["sentiment_status"] == "skipped"
    assert d3["sentiment_label"] == "positive"  # from rating 4
    assert d3["sentiment_score"] is None and d3["key_topics"] is None
    assert d3["respondent_email"] is None

    # ------------------------------------------------------------------ re-analyze
    calls_before = len(fake_claude.calls)
    res = client.post(f"{API}/responses/{r4['id']}/analyze", headers=h)
    assert res.status_code == 202, res.text
    queued = res.json()
    assert queued["sentiment_status"] == "pending"
    assert queued["sentiment_label"] is None and queued["key_topics"] is None
    assert len(fake_claude.calls) == calls_before + 1
    d4 = client.get(f"{API}/responses/{r4['id']}", headers=h).json()
    assert d4["sentiment_status"] == "completed"
    assert d4["sentiment_label"] == "mixed"
    assert d4["key_topics"] == ["food quality", "wait time"]

    # ------------------------------------------------------------------ analytics
    def analytics(path: str, **params: Any) -> Any:
        r = client.get(f"{API}/analytics/{path}", params=params, headers=h)
        assert r.status_code == 200, r.text
        return r.json()

    expected_overview = {
        "total_responses": 4,
        "avg_rating": 3.25,  # (5 + 1 + 4 + 3) / 4
        "nps": 25,  # promoters {10, 9}, detractors {2}, passive {7}: 100 * (2 - 1) / 4
        "positive_pct": 50.0,  # 2 positive of 4 labelled
        "sentiment_counts": {
            "positive": 2,
            "neutral": 0,
            "negative": 1,
            "mixed": 1,
            "unanalyzed": 0,
        },
        "responses_change_pct": None,  # nothing in the previous period
    }
    assert analytics("overview") == expected_overview
    assert analytics("overview", form_id=form_id) == expected_overview
    yesterday = (today - timedelta(days=1)).isoformat()
    empty = analytics("overview", date_from=yesterday, date_to=yesterday)
    assert empty["total_responses"] == 0 and empty["avg_rating"] is None and empty["nps"] is None

    points = analytics("trends", form_id=form_id)["points"]
    assert len(points) == 30
    assert points[-1] == {
        "date": today.isoformat(),
        "responses": 4,
        "positive": 2,
        "neutral": 0,
        "negative": 1,
        "mixed": 1,
        "avg_rating": 3.25,
    }
    assert sum(p["responses"] for p in points) == 4
    assert all(p["avg_rating"] is None for p in points[:-1])

    assert analytics("topics")["topics"] == [
        {
            "topic": "food quality",
            "count": 3,
            "positive": 1,
            "neutral": 0,
            "negative": 1,
            "mixed": 1,
        },
        {"topic": "wait time", "count": 2, "positive": 0, "neutral": 0, "negative": 1, "mixed": 1},
        {
            "topic": "staff friendliness",
            "count": 1,
            "positive": 1,
            "neutral": 0,
            "negative": 0,
            "mixed": 0,
        },
    ]
    negatives = analytics("recent-negative", limit=5)
    assert [n["id"] for n in negatives] == [r2["id"]]
    assert negatives[0]["form_title"] == "Bistro feedback"
    assert negatives[0]["excerpt"] == "We waited an hour and the food was COLD."

    summary = client.get(f"{API}/forms", headers=h).json()
    assert len(summary) == 1
    assert summary[0]["response_count"] == 4
    assert summary[0]["question_count"] == 5
    assert summary[0]["last_response_at"] is not None

    # ------------------------------------------------------------------ second user sees nothing
    _, oh = make_user("intruder@example.com")
    response_ids = [r1["id"], r2["id"], r3["id"], r4["id"]]
    assert client.get(f"{API}/forms", headers=oh).json() == []
    not_found: list[tuple[str, str, dict[str, Any] | None]] = [
        ("GET", f"/forms/{form_id}", None),
        ("PUT", f"/forms/{form_id}", _update_body(form, title="Hijacked")),
        ("POST", f"/forms/{form_id}/duplicate", None),
        ("GET", f"/forms/{form_id}/share", None),
        ("GET", f"/forms/{form_id}/qr?format=png", None),
        ("GET", f"/forms/{form_id}/qr?format=svg", None),
        ("GET", f"/forms/{form_id}/responses", None),
        ("GET", f"/analytics/overview?form_id={form_id}", None),
        ("GET", f"/analytics/trends?form_id={form_id}", None),
        ("GET", f"/analytics/topics?form_id={form_id}", None),
        ("GET", f"/analytics/recent-negative?form_id={form_id}", None),
        ("DELETE", f"/forms/{form_id}", None),
    ]
    for rid in response_ids:
        not_found += [
            ("GET", f"/responses/{rid}", None),
            ("POST", f"/responses/{rid}/analyze", None),
            ("DELETE", f"/responses/{rid}", None),
        ]
    for method, path, body in not_found:
        r = client.request(method, f"{API}{path}", json=body, headers=oh)
        assert r.status_code == 404, (method, path, r.status_code, r.text)
    other_overview = client.get(f"{API}/analytics/overview", headers=oh).json()
    assert other_overview["total_responses"] == 0
    assert other_overview["sentiment_counts"]["positive"] == 0
    assert client.get(f"{API}/analytics/topics", headers=oh).json() == {"topics": []}
    assert client.get(f"{API}/analytics/recent-negative", headers=oh).json() == []
    # ...and none of those attempts changed anything.
    assert client.get(f"{API}/forms/{form_id}", headers=h).json() == form
    assert listing()["total"] == 4
    assert analytics("overview") == expected_overview

    # ------------------------------------------------------------------ pause
    res = client.put(f"{API}/forms/{form_id}", json=_update_body(form, is_active=False), headers=h)
    assert res.status_code == 200, res.text
    assert res.json()["is_active"] is False
    res = client.get(f"{API}/public/forms/{public_id}")
    assert res.status_code == 410
    assert "no longer accepting responses" in res.json()["detail"]
    res = client.post(
        f"{API}/public/forms/{public_id}/responses",
        json={"answers": [ans(rating_q, value_number=5)]},
    )
    assert res.status_code == 410
    assert listing()["total"] == 4  # nothing stored
    assert client.get(f"{API}/public/forms/not-a-real-id").status_code == 404

    # ------------------------------------------------------------------ duplicate
    res = client.post(f"{API}/forms/{form_id}/duplicate", headers=h)
    assert res.status_code == 201, res.text
    copy = res.json()
    assert copy["title"] == "Bistro feedback (copy)"
    assert copy["id"] != form_id and copy["public_id"] != public_id
    assert [(q["type"], q["label"], q["options"]) for q in copy["questions"]] == [
        (q["type"], q["label"], q["options"]) for q in form["questions"]
    ]
    assert not {q["id"] for q in copy["questions"]} & {q["id"] for q in form["questions"]}
    forms_now = {f["id"]: f for f in client.get(f"{API}/forms", headers=h).json()}
    assert forms_now[copy["id"]]["response_count"] == 0
    assert forms_now[form_id]["response_count"] == 4
    assert client.get(f"{API}/forms/{copy['id']}/responses", headers=h).json()["total"] == 0

    # ------------------------------------------------------------------ delete
    assert client.delete(f"{API}/forms/{form_id}", headers=h).status_code == 204
    assert client.get(f"{API}/forms/{form_id}", headers=h).status_code == 404
    assert client.get(f"{API}/forms/{form_id}/responses", headers=h).status_code == 404
    for rid in response_ids:
        assert client.get(f"{API}/responses/{rid}", headers=h).status_code == 404
    assert client.get(f"{API}/public/forms/{public_id}").status_code == 404
    assert db.scalar(select(func.count()).select_from(Response)) == 0
    assert db.scalar(select(func.count()).select_from(Answer)) == 0
    assert [f["id"] for f in client.get(f"{API}/forms", headers=h).json()] == [copy["id"]]

    zero = analytics("overview")
    assert zero == {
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
    assert sum(p["responses"] for p in analytics("trends")["points"]) == 0
    assert analytics("topics") == {"topics": []}
    assert analytics("recent-negative") == []
    # The deleted form id is now simply unknown for analytics as well.
    r = client.get(f"{API}/analytics/overview", params={"form_id": form_id}, headers=h)
    assert r.status_code == 404
