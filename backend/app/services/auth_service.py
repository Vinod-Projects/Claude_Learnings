"""Auth business logic: registration, login, refresh-token rotation, profile updates."""

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, cast

from sqlalchemy import CursorResult, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.jwt import create_access_token, create_refresh_token, hash_refresh_token
from app.auth.security import DUMMY_PASSWORD_HASH, hash_password, verify_password
from app.config import settings
from app.exceptions import BadRequestError, ConflictError, UnauthorizedError
from app.models import RefreshToken, User
from app.schemas.auth import (
    LoginRequest,
    RegisterRequest,
    TokenPair,
    UpdateMeRequest,
    UserOut,
)

logger = logging.getLogger(__name__)

INVALID_CREDENTIALS = "Incorrect email or password"
INVALID_REFRESH = "Invalid or expired refresh token"


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalars(select(User).where(User.email == email.strip().lower())).first()


def _issue_tokens(db: Session, user: User) -> TokenPair:
    """Create an access token and a stored (hashed) refresh token; commits."""
    raw_refresh = create_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_refresh_token(raw_refresh),
            expires_at=datetime.now(timezone.utc)
            + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    db.commit()
    db.refresh(user)
    return TokenPair(
        access_token=create_access_token(user.id),
        refresh_token=raw_refresh,
        user=UserOut.model_validate(user),
    )


def register(db: Session, data: RegisterRequest) -> TokenPair:
    email = str(data.email).lower()
    if get_user_by_email(db, email) is not None:
        raise ConflictError("An account with this email already exists")
    user = User(
        email=email,
        hashed_password=hash_password(data.password),
        full_name=data.full_name,
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError("An account with this email already exists") from exc
    logger.info("Registered user id=%s", user.id)
    return _issue_tokens(db, user)


def login(db: Session, data: LoginRequest) -> TokenPair:
    user = get_user_by_email(db, str(data.email))
    if user is None:
        # Spend comparable time so unknown emails are not distinguishable by timing.
        verify_password(data.password, DUMMY_PASSWORD_HASH)
        raise UnauthorizedError(INVALID_CREDENTIALS)
    if not verify_password(data.password, user.hashed_password) or not user.is_active:
        raise UnauthorizedError(INVALID_CREDENTIALS)
    return _issue_tokens(db, user)


def _get_stored_token(db: Session, raw_token: str) -> RefreshToken | None:
    return db.scalars(
        select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw_token))
    ).first()


def revoke_all_refresh_tokens(db: Session, user_id: int) -> int:
    """Revoke every active refresh token of the user (caller commits); return the count."""
    result = cast(
        CursorResult[Any],
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user_id, RefreshToken.revoked.is_(False))
            .values(revoked=True)
            .execution_options(synchronize_session=False)
        ),
    )
    return result.rowcount


def _handle_reuse(db: Session, user_id: int) -> UnauthorizedError:
    """A revoked token was presented: assume theft and revoke the whole token family."""
    db.rollback()
    revoked = revoke_all_refresh_tokens(db, user_id)
    db.commit()
    logger.warning(
        "Reuse of revoked refresh token for user id=%s; revoked %d active token(s)",
        user_id,
        revoked,
    )
    return UnauthorizedError(INVALID_REFRESH)


def refresh(db: Session, raw_token: str) -> TokenPair:
    """Rotate a refresh token: atomically revoke the presented one and issue a new pair.

    Presenting an already-revoked token (or losing the rotation race to a concurrent
    request) is treated as reuse: all of the user's refresh tokens are revoked.
    """
    stored = _get_stored_token(db, raw_token)
    if stored is None:
        raise UnauthorizedError(INVALID_REFRESH)
    if stored.revoked:
        raise _handle_reuse(db, stored.user_id)
    if stored.expires_at <= datetime.now(timezone.utc):
        raise UnauthorizedError(INVALID_REFRESH)
    user = db.get(User, stored.user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError(INVALID_REFRESH)
    result = cast(
        CursorResult[Any],
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.id == stored.id, RefreshToken.revoked.is_(False))
            .values(revoked=True)
            .execution_options(synchronize_session=False)
        ),
    )
    if result.rowcount != 1:
        raise _handle_reuse(db, stored.user_id)
    return _issue_tokens(db, user)


def logout(db: Session, raw_token: str) -> None:
    """Revoke a refresh token. Idempotent: unknown or already-revoked tokens are ignored."""
    stored = _get_stored_token(db, raw_token)
    if stored is not None and not stored.revoked:
        stored.revoked = True
        db.commit()


def update_me(db: Session, user: User, data: UpdateMeRequest) -> User:
    fields = data.model_fields_set
    if "full_name" in fields:
        name = data.full_name.strip() if data.full_name else None
        user.full_name = name or None
    if data.new_password is not None:
        if not data.current_password or not verify_password(
            data.current_password, user.hashed_password
        ):
            raise BadRequestError("Current password is incorrect")
        user.hashed_password = hash_password(data.new_password)
        revoked = revoke_all_refresh_tokens(db, user.id)
        logger.info(
            "Password changed for user id=%s; revoked %d refresh token(s)", user.id, revoked
        )
    db.commit()
    db.refresh(user)
    return user
