"""Shared pytest fixtures for the FeedbackHub backend.

Each test gets a fresh SQLite database file (or a reset PostgreSQL database when
TEST_DATABASE_URL is set, as in CI). ``app.database.SessionLocal`` is
patched to point at it, so code that opens its own session (background tasks)
uses the test database too. Rate limiting is off unless a test turns it on.

Fixtures:
    db             - SQLAlchemy Session bound to the test database
    client         - FastAPI TestClient (no auth header)
    user           - a registered User (email "owner@example.com", password "password123")
    auth_headers   - {"Authorization": "Bearer <access token>"} for ``user``
    other_user / other_auth_headers - a second user, for ownership-isolation tests
    make_user(email) - factory returning (User, headers)
"""

import os
from collections.abc import Callable, Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

import app.database as database
from app.config import settings
from app.database import Base, create_db_engine, get_db
from app.main import app
from app.models import User
from app.rate_limit import limiter

TEST_PASSWORD = "password123"


@pytest.fixture(autouse=True)
def _test_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    """Never call the real Claude API from tests; keep rate limits off by default."""
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", None)
    limiter.enabled = False
    limiter.reset()


@pytest.fixture()
def session_factory(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> Generator[sessionmaker[Session], None, None]:
    # TEST_DATABASE_URL (set in CI) runs the suite on PostgreSQL; tables are recreated per test.
    test_url = os.environ.get("TEST_DATABASE_URL")
    engine = create_db_engine(test_url or f"sqlite:///{tmp_path / 'test.db'}")
    if test_url:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    monkeypatch.setattr(database, "SessionLocal", factory)
    yield factory
    engine.dispose()


@pytest.fixture()
def db(session_factory: sessionmaker[Session]) -> Generator[Session, None, None]:
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(session_factory: sessionmaker[Session]) -> Generator[TestClient, None, None]:
    def _get_db() -> Generator[Session, None, None]:
        session = session_factory()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def make_user(client: TestClient, db: Session) -> Callable[[str], tuple[User, dict[str, str]]]:
    """Register a user through the API and return (User, auth headers)."""

    def _make(email: str) -> tuple[User, dict[str, str]]:
        res = client.post(
            "/api/v1/auth/register",
            json={"email": email, "password": TEST_PASSWORD, "full_name": "Test User"},
        )
        assert res.status_code == 201, res.text
        body = res.json()
        user = db.get(User, body["user"]["id"])
        assert user is not None
        return user, {"Authorization": f"Bearer {body['access_token']}"}

    return _make


@pytest.fixture()
def _owner(make_user: Callable[[str], tuple[User, dict[str, str]]]) -> tuple[User, dict[str, str]]:
    return make_user("owner@example.com")


@pytest.fixture()
def user(_owner: tuple[User, dict[str, str]]) -> User:
    return _owner[0]


@pytest.fixture()
def auth_headers(_owner: tuple[User, dict[str, str]]) -> dict[str, str]:
    return _owner[1]


@pytest.fixture()
def _other(make_user: Callable[[str], tuple[User, dict[str, str]]]) -> tuple[User, dict[str, str]]:
    return make_user("other@example.com")


@pytest.fixture()
def other_user(_other: tuple[User, dict[str, str]]) -> User:
    return _other[0]


@pytest.fixture()
def other_auth_headers(_other: tuple[User, dict[str, str]]) -> dict[str, str]:
    return _other[1]
