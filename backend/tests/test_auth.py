"""Tests for the Auth module (/api/v1/auth/*)."""

from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app import database
from app.auth.jwt import create_access_token, decode_access_token, hash_refresh_token
from app.auth.security import hash_password, verify_password
from app.config import settings
from app.models import RefreshToken, User
from app.rate_limit import limiter
from app.services import auth_service
from tests.conftest import TEST_PASSWORD

API = "/api/v1/auth"


def _register(
    client: TestClient, email: str = "alice@example.com", password: str = "secret123"
) -> dict:
    res = client.post(
        f"{API}/register", json={"email": email, "password": password, "full_name": "Alice"}
    )
    assert res.status_code == 201, res.text
    return res.json()


def _bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


# --- unit helpers -----------------------------------------------------------------------


def test_password_hashing_roundtrip() -> None:
    hashed = hash_password("hunter2hunter2")
    assert hashed != "hunter2hunter2"
    assert verify_password("hunter2hunter2", hashed)
    assert not verify_password("wrong-password", hashed)
    assert not verify_password("x", "not-a-bcrypt-hash")


def test_access_token_roundtrip() -> None:
    token = create_access_token(42)
    assert decode_access_token(token) == 42
    claims = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert claims["sub"] == "42"
    assert claims["type"] == "access"
    assert "exp" in claims and "iat" in claims


# --- register -----------------------------------------------------------------------------


def test_register_returns_token_pair(client: TestClient, db: Session) -> None:
    body = _register(client, email="  Alice@Example.COM ")
    assert body["token_type"] == "bearer"
    assert body["access_token"] and body["refresh_token"]
    assert body["user"]["email"] == "alice@example.com"
    assert body["user"]["full_name"] == "Alice"
    assert set(body["user"]) == {"id", "email", "full_name", "created_at"}

    user = db.scalars(select(User).where(User.email == "alice@example.com")).one()
    assert user.hashed_password != "secret123"
    stored = db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id)).one()
    # Only the hash of the refresh token is stored.
    assert stored.token_hash == hash_refresh_token(body["refresh_token"])
    assert stored.token_hash != body["refresh_token"]


def test_register_without_full_name(client: TestClient) -> None:
    res = client.post(f"{API}/register", json={"email": "bob@example.com", "password": "12345678"})
    assert res.status_code == 201
    assert res.json()["user"]["full_name"] is None


def test_register_duplicate_email_is_case_insensitive(client: TestClient) -> None:
    _register(client, email="dup@example.com")
    res = client.post(
        f"{API}/register", json={"email": "DUP@example.com", "password": "another123"}
    )
    assert res.status_code == 409
    assert "detail" in res.json()


def test_register_validation(client: TestClient) -> None:
    bad = [
        {"email": "not-an-email", "password": "secret123"},
        {"email": "a@example.com", "password": "short"},
        {"email": "a@example.com", "password": "x" * 129},
        {"email": "a@example.com", "password": "secret123", "full_name": "n" * 101},
    ]
    for payload in bad:
        assert client.post(f"{API}/register", json=payload).status_code == 422, payload


# --- login --------------------------------------------------------------------------------


def test_login_success(client: TestClient, user: User) -> None:
    res = client.post(
        f"{API}/login", json={"email": "OWNER@example.com", "password": TEST_PASSWORD}
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["user"]["id"] == user.id
    me = client.get(f"{API}/me", headers=_bearer(body["access_token"]))
    assert me.status_code == 200


def test_login_bad_credentials_same_message(client: TestClient, user: User) -> None:
    wrong_pw = client.post(f"{API}/login", json={"email": user.email, "password": "wrongpass"})
    unknown = client.post(
        f"{API}/login", json={"email": "nobody@example.com", "password": TEST_PASSWORD}
    )
    assert wrong_pw.status_code == 401
    assert unknown.status_code == 401
    assert wrong_pw.json()["detail"] == unknown.json()["detail"]


def test_login_inactive_user_rejected(client: TestClient, db: Session, user: User) -> None:
    user.is_active = False
    db.commit()
    res = client.post(f"{API}/login", json={"email": user.email, "password": TEST_PASSWORD})
    assert res.status_code == 401


def test_login_rate_limited(client: TestClient, user: User) -> None:
    limiter.enabled = True
    try:
        payload = {"email": user.email, "password": "wrongpass"}
        for _ in range(5):
            assert client.post(f"{API}/login", json=payload).status_code == 401
        assert client.post(f"{API}/login", json=payload).status_code == 429
    finally:
        limiter.enabled = False
        limiter.reset()


# --- refresh / logout ---------------------------------------------------------------------


def test_refresh_rotates_token(client: TestClient, db: Session) -> None:
    body = _register(client)
    old_refresh = body["refresh_token"]

    res = client.post(f"{API}/refresh", json={"refresh_token": old_refresh})
    assert res.status_code == 200, res.text
    new = res.json()
    assert new["refresh_token"] != old_refresh
    assert new["user"]["email"] == "alice@example.com"
    assert client.get(f"{API}/me", headers=_bearer(new["access_token"])).status_code == 200

    old_row = db.scalars(
        select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(old_refresh))
    ).one()
    assert old_row.revoked is True

    # The new one can be rotated again.
    again = client.post(f"{API}/refresh", json={"refresh_token": new["refresh_token"]})
    assert again.status_code == 200


def test_refresh_reuse_revokes_all_user_tokens(client: TestClient, db: Session) -> None:
    first = _register(client)
    second_login = client.post(
        f"{API}/login", json={"email": "alice@example.com", "password": "secret123"}
    ).json()
    bystander = _register(client, email="bob@example.com")
    rotated = client.post(f"{API}/refresh", json={"refresh_token": first["refresh_token"]}).json()

    # Replaying the revoked token is reuse: 401 and every Alice token is revoked.
    res = client.post(f"{API}/refresh", json={"refresh_token": first["refresh_token"]})
    assert res.status_code == 401
    for token in (rotated["refresh_token"], second_login["refresh_token"]):
        assert client.post(f"{API}/refresh", json={"refresh_token": token}).status_code == 401
    db.expire_all()
    alice_id = first["user"]["id"]
    active = db.scalars(
        select(RefreshToken).where(
            RefreshToken.user_id == alice_id, RefreshToken.revoked.is_(False)
        )
    ).all()
    assert active == []
    # Other users are unaffected.
    ok = client.post(f"{API}/refresh", json={"refresh_token": bystander["refresh_token"]})
    assert ok.status_code == 200


def test_refresh_lost_rotation_race_is_treated_as_reuse(
    client: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A concurrent request revokes the token between the read and the atomic UPDATE."""
    body = _register(client)
    other = client.post(
        f"{API}/login", json={"email": "alice@example.com", "password": "secret123"}
    ).json()
    real_get = auth_service._get_stored_token

    def racing_get(session: Session, raw_token: str) -> RefreshToken | None:
        stored = real_get(session, raw_token)
        assert stored is not None and stored.revoked is False
        with database.SessionLocal() as concurrent:
            concurrent.execute(
                update(RefreshToken).where(RefreshToken.id == stored.id).values(revoked=True)
            )
            concurrent.commit()
        return stored

    monkeypatch.setattr(auth_service, "_get_stored_token", racing_get)
    res = client.post(f"{API}/refresh", json={"refresh_token": body["refresh_token"]})
    assert res.status_code == 401
    monkeypatch.undo()
    # The whole family was revoked, including the other session's token.
    assert (
        client.post(f"{API}/refresh", json={"refresh_token": other["refresh_token"]}).status_code
        == 401
    )


def test_refresh_rate_limited(client: TestClient) -> None:
    limiter.enabled = True
    try:
        for _ in range(30):
            assert client.post(f"{API}/refresh", json={"refresh_token": "nope"}).status_code == 401
        res = client.post(f"{API}/refresh", json={"refresh_token": "nope"})
        assert res.status_code == 429
        assert res.headers["Retry-After"] == "60"
    finally:
        limiter.enabled = False
        limiter.reset()


def test_register_rate_limited(client: TestClient) -> None:
    limiter.enabled = True
    try:
        for i in range(5):
            _register(client, email=f"user{i}@example.com")
        res = client.post(
            f"{API}/register", json={"email": "user9@example.com", "password": "secret123"}
        )
        assert res.status_code == 429
        assert res.json() == {"detail": "Too many requests. Please try again later."}
    finally:
        limiter.enabled = False
        limiter.reset()


def test_register_rejects_password_over_72_bytes(client: TestClient) -> None:
    # "é" is 2 bytes in UTF-8: 25 of them = 50 bytes (ok); 37 = 74 bytes (rejected,
    # although 37 characters is well under the 128-character limit).
    ok = client.post(f"{API}/register", json={"email": "a@example.com", "password": "é" * 25})
    assert ok.status_code == 201
    res = client.post(f"{API}/register", json={"email": "b@example.com", "password": "é" * 37})
    assert res.status_code == 422
    assert "72 bytes" in res.text
    # Exactly 72 ASCII bytes is accepted; 73 is not.
    assert (
        client.post(
            f"{API}/register", json={"email": "c@example.com", "password": "x" * 72}
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"{API}/register", json={"email": "d@example.com", "password": "x" * 73}
        ).status_code
        == 422
    )


def test_refresh_unknown_token(client: TestClient) -> None:
    res = client.post(f"{API}/refresh", json={"refresh_token": "does-not-exist"})
    assert res.status_code == 401


def test_refresh_expired_token(client: TestClient, db: Session) -> None:
    body = _register(client)
    row = db.scalars(
        select(RefreshToken).where(
            RefreshToken.token_hash == hash_refresh_token(body["refresh_token"])
        )
    ).one()
    row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()
    res = client.post(f"{API}/refresh", json={"refresh_token": body["refresh_token"]})
    assert res.status_code == 401


def test_refresh_inactive_user(client: TestClient, db: Session) -> None:
    body = _register(client)
    user = db.get(User, body["user"]["id"])
    assert user is not None
    user.is_active = False
    db.commit()
    res = client.post(f"{API}/refresh", json={"refresh_token": body["refresh_token"]})
    assert res.status_code == 401


def test_logout_revokes_and_is_idempotent(client: TestClient) -> None:
    body = _register(client)
    token = body["refresh_token"]
    assert client.post(f"{API}/logout", json={"refresh_token": token}).status_code == 204
    assert client.post(f"{API}/logout", json={"refresh_token": token}).status_code == 204
    assert client.post(f"{API}/logout", json={"refresh_token": "unknown"}).status_code == 204
    assert client.post(f"{API}/refresh", json={"refresh_token": token}).status_code == 401


# --- me -----------------------------------------------------------------------------------


def test_me_returns_current_user(
    client: TestClient, user: User, auth_headers: dict[str, str]
) -> None:
    res = client.get(f"{API}/me", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["id"] == user.id
    assert body["email"] == "owner@example.com"
    assert body["full_name"] == "Test User"
    assert "hashed_password" not in body


def test_me_requires_auth(client: TestClient) -> None:
    res = client.get(f"{API}/me")
    assert res.status_code == 401
    assert res.json()["detail"]


def test_me_bad_token(client: TestClient) -> None:
    assert client.get(f"{API}/me", headers=_bearer("garbage.token.value")).status_code == 401
    forged = jwt.encode(
        {
            "sub": "1",
            "type": "access",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
            "iat": datetime.now(timezone.utc),
        },
        "wrong-secret",
        algorithm="HS256",
    )
    assert client.get(f"{API}/me", headers=_bearer(forged)).status_code == 401


def test_me_wrong_token_type(client: TestClient, user: User) -> None:
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {"sub": str(user.id), "type": "refresh", "exp": now + timedelta(minutes=5), "iat": now},
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )
    assert client.get(f"{API}/me", headers=_bearer(token)).status_code == 401


def test_me_expired_token(client: TestClient, user: User) -> None:
    token = create_access_token(user.id, expires_delta=timedelta(seconds=-10))
    res = client.get(f"{API}/me", headers=_bearer(token))
    assert res.status_code == 401


def test_me_unknown_user(client: TestClient) -> None:
    token = create_access_token(999_999)
    assert client.get(f"{API}/me", headers=_bearer(token)).status_code == 401


def test_me_inactive_user(
    client: TestClient, db: Session, user: User, auth_headers: dict[str, str]
) -> None:
    user.is_active = False
    db.commit()
    assert client.get(f"{API}/me", headers=auth_headers).status_code == 401


def test_update_full_name(client: TestClient, auth_headers: dict[str, str]) -> None:
    res = client.put(f"{API}/me", headers=auth_headers, json={"full_name": "  New Name  "})
    assert res.status_code == 200, res.text
    assert res.json()["full_name"] == "New Name"
    assert client.get(f"{API}/me", headers=auth_headers).json()["full_name"] == "New Name"


def test_update_full_name_too_long(client: TestClient, auth_headers: dict[str, str]) -> None:
    res = client.put(f"{API}/me", headers=auth_headers, json={"full_name": "x" * 101})
    assert res.status_code == 422


def test_change_password(client: TestClient, user: User, auth_headers: dict[str, str]) -> None:
    res = client.put(
        f"{API}/me",
        headers=auth_headers,
        json={"current_password": TEST_PASSWORD, "new_password": "brand-new-pass"},
    )
    assert res.status_code == 200, res.text
    old = client.post(f"{API}/login", json={"email": user.email, "password": TEST_PASSWORD})
    assert old.status_code == 401
    new = client.post(f"{API}/login", json={"email": user.email, "password": "brand-new-pass"})
    assert new.status_code == 200


def test_change_password_requires_current(
    client: TestClient, user: User, auth_headers: dict[str, str]
) -> None:
    missing = client.put(f"{API}/me", headers=auth_headers, json={"new_password": "brand-new-pass"})
    wrong = client.put(
        f"{API}/me",
        headers=auth_headers,
        json={"current_password": "not-my-password", "new_password": "brand-new-pass"},
    )
    assert missing.status_code == 400
    assert wrong.status_code == 400
    ok = client.post(f"{API}/login", json={"email": user.email, "password": TEST_PASSWORD})
    assert ok.status_code == 200


def test_change_password_too_short(client: TestClient, auth_headers: dict[str, str]) -> None:
    res = client.put(
        f"{API}/me",
        headers=auth_headers,
        json={"current_password": TEST_PASSWORD, "new_password": "short"},
    )
    assert res.status_code == 422


def test_change_password_rejects_new_password_over_72_bytes(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    res = client.put(
        f"{API}/me",
        headers=auth_headers,
        json={"current_password": TEST_PASSWORD, "new_password": "密码" * 13},  # 26 chars, 78 B
    )
    assert res.status_code == 422
    assert "72 bytes" in res.text


def test_change_password_revokes_all_refresh_tokens(client: TestClient) -> None:
    body = _register(client)
    other = client.post(
        f"{API}/login", json={"email": "alice@example.com", "password": "secret123"}
    ).json()
    headers = _bearer(body["access_token"])
    res = client.put(
        f"{API}/me",
        headers=headers,
        json={"current_password": "secret123", "new_password": "brand-new-pass"},
    )
    assert res.status_code == 200, res.text
    for token in (body["refresh_token"], other["refresh_token"]):
        assert client.post(f"{API}/refresh", json={"refresh_token": token}).status_code == 401
    # The current access token keeps working until it expires.
    assert client.get(f"{API}/me", headers=headers).status_code == 200


def test_update_name_keeps_refresh_tokens(client: TestClient) -> None:
    body = _register(client)
    res = client.put(
        f"{API}/me", headers=_bearer(body["access_token"]), json={"full_name": "Alice B"}
    )
    assert res.status_code == 200
    again = client.post(f"{API}/refresh", json={"refresh_token": body["refresh_token"]})
    assert again.status_code == 200


def test_update_me_requires_auth(client: TestClient) -> None:
    assert client.put(f"{API}/me", json={"full_name": "X"}).status_code == 401
