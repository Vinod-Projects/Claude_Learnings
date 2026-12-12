"""Tests for the Sharing module: /forms/{id}/share and /forms/{id}/qr."""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Form, User
from app.services import qr_service

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


@pytest.fixture()
def form(db: Session, user: User) -> Form:
    f = Form(user_id=user.id, title="Cafe feedback")
    db.add(f)
    db.commit()
    db.refresh(f)
    return f


@pytest.fixture()
def other_form(db: Session, other_user: User) -> Form:
    f = Form(user_id=other_user.id, title="Someone else's form")
    db.add(f)
    db.commit()
    db.refresh(f)
    return f


# --------------------------------------------------------------------------- #
# qr_service unit tests
# --------------------------------------------------------------------------- #


def test_build_public_url_strips_trailing_slash(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "PUBLIC_APP_URL", "https://app.example.com/")
    assert qr_service.build_public_url("abc123") == "https://app.example.com/f/abc123"
    assert qr_service.build_qr_target("abc123") == "https://app.example.com/f/abc123?src=qr"


def test_make_qr_png_and_svg() -> None:
    png = qr_service.make_qr("https://example.com/f/x?src=qr", "png", 4)
    assert png.startswith(PNG_MAGIC)
    svg = qr_service.make_qr("https://example.com/f/x?src=qr", "svg", 4)
    assert b"<svg" in svg
    assert b"#1e1b4b" in svg.lower()


def test_make_qr_scale_changes_png_size() -> None:
    small = qr_service.make_qr("https://example.com", "png", 1)
    large = qr_service.make_qr("https://example.com", "png", 10)
    # PNG IHDR width is bytes 16-20 (big-endian).
    width_small = int.from_bytes(small[16:20], "big")
    width_large = int.from_bytes(large[16:20], "big")
    assert width_large == width_small * 10


# --------------------------------------------------------------------------- #
# GET /forms/{id}/share
# --------------------------------------------------------------------------- #


def test_share_info(
    client: TestClient,
    auth_headers: dict[str, str],
    form: Form,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "PUBLIC_APP_URL", "https://app.example.com")
    res = client.get(f"/api/v1/forms/{form.id}/share", headers=auth_headers)
    assert res.status_code == 200, res.text
    body = res.json()
    assert set(body) == {"public_url", "qr_png_url", "qr_svg_url"}
    assert body["public_url"] == f"https://app.example.com/f/{form.public_id}"
    assert body["qr_png_url"] == f"http://testserver/api/v1/forms/{form.id}/qr?format=png"
    assert body["qr_svg_url"] == f"http://testserver/api/v1/forms/{form.id}/qr?format=svg"


def test_share_info_urls_are_fetchable(
    client: TestClient, auth_headers: dict[str, str], form: Form
) -> None:
    body = client.get(f"/api/v1/forms/{form.id}/share", headers=auth_headers).json()
    png = client.get(body["qr_png_url"], headers=auth_headers)
    assert png.status_code == 200
    assert png.headers["content-type"] == "image/png"
    svg = client.get(body["qr_svg_url"], headers=auth_headers)
    assert svg.status_code == 200
    assert svg.headers["content-type"].startswith("image/svg+xml")


def test_share_info_requires_auth(client: TestClient, form: Form) -> None:
    res = client.get(f"/api/v1/forms/{form.id}/share")
    assert res.status_code == 401


def test_share_info_other_users_form_is_404(
    client: TestClient, auth_headers: dict[str, str], other_form: Form
) -> None:
    res = client.get(f"/api/v1/forms/{other_form.id}/share", headers=auth_headers)
    assert res.status_code == 404


def test_share_info_unknown_form_is_404(client: TestClient, auth_headers: dict[str, str]) -> None:
    res = client.get("/api/v1/forms/99999/share", headers=auth_headers)
    assert res.status_code == 404


# --------------------------------------------------------------------------- #
# GET /forms/{id}/qr
# --------------------------------------------------------------------------- #


def test_qr_png_default(client: TestClient, auth_headers: dict[str, str], form: Form) -> None:
    res = client.get(f"/api/v1/forms/{form.id}/qr", headers=auth_headers)
    assert res.status_code == 200
    assert res.headers["content-type"] == "image/png"
    assert res.content.startswith(PNG_MAGIC)
    assert (
        res.headers["content-disposition"]
        == f'attachment; filename="feedbackhub-{form.public_id}.png"'
    )


def test_qr_svg(client: TestClient, auth_headers: dict[str, str], form: Form) -> None:
    res = client.get(f"/api/v1/forms/{form.id}/qr?format=svg&scale=4", headers=auth_headers)
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("image/svg+xml")
    assert b"<svg" in res.content
    assert (
        res.headers["content-disposition"]
        == f'attachment; filename="feedbackhub-{form.public_id}.svg"'
    )


def test_qr_encodes_public_url_with_src(
    client: TestClient,
    auth_headers: dict[str, str],
    form: Form,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "PUBLIC_APP_URL", "https://app.example.com/")
    calls: list[tuple[Any, ...]] = []
    real_make_qr = qr_service.make_qr

    def spy(data: str, fmt: qr_service.QrFormat, scale: int) -> bytes:
        calls.append((data, fmt, scale))
        return real_make_qr(data, fmt, scale)

    monkeypatch.setattr(qr_service, "make_qr", spy)
    res = client.get(f"/api/v1/forms/{form.id}/qr?format=svg&scale=7", headers=auth_headers)
    assert res.status_code == 200
    assert calls == [(f"https://app.example.com/f/{form.public_id}?src=qr", "svg", 7)]


def test_qr_requires_auth(client: TestClient, form: Form) -> None:
    res = client.get(f"/api/v1/forms/{form.id}/qr")
    assert res.status_code == 401


def test_qr_other_users_form_is_404(
    client: TestClient, auth_headers: dict[str, str], other_form: Form
) -> None:
    res = client.get(f"/api/v1/forms/{other_form.id}/qr", headers=auth_headers)
    assert res.status_code == 404


@pytest.mark.parametrize(
    "query",
    ["format=jpg", "format=PDF", "scale=0", "scale=21", "scale=abc"],
)
def test_qr_bad_params_422(
    client: TestClient, auth_headers: dict[str, str], form: Form, query: str
) -> None:
    res = client.get(f"/api/v1/forms/{form.id}/qr?{query}", headers=auth_headers)
    assert res.status_code == 422


@pytest.mark.parametrize("scale", [1, 20])
def test_qr_scale_bounds_accepted(
    client: TestClient, auth_headers: dict[str, str], form: Form, scale: int
) -> None:
    res = client.get(f"/api/v1/forms/{form.id}/qr?scale={scale}", headers=auth_headers)
    assert res.status_code == 200
