"""Auth request/response schemas (see contract section 3, "Auth")."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def _normalise_email(value: object) -> object:
    if isinstance(value, str):
        return value.strip().lower()
    return value


BCRYPT_MAX_PASSWORD_BYTES = 72
PASSWORD_TOO_LONG = (
    f"Password must be at most {BCRYPT_MAX_PASSWORD_BYTES} bytes when UTF-8 encoded "
    "(fewer characters if it uses accented letters, non-Latin scripts or emoji)"
)


def _check_password_bytes(value: str | None) -> str | None:
    """bcrypt ignores everything after 72 bytes, so refuse longer passwords outright."""
    if value is not None and len(value.encode("utf-8")) > BCRYPT_MAX_PASSWORD_BYTES:
        raise ValueError(PASSWORD_TOO_LONG)
    return value


def _normalise_name(value: object) -> object:
    if isinstance(value, str):
        stripped = value.strip()
        return stripped or None
    return value


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str | None = Field(default=None, max_length=100)

    _email = field_validator("email", mode="before")(_normalise_email)
    _name = field_validator("full_name", mode="before")(_normalise_name)
    _password = field_validator("password")(_check_password_bytes)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    _email = field_validator("email", mode="before")(_normalise_email)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1, max_length=512)


class LogoutRequest(BaseModel):
    refresh_token: str = Field(min_length=1, max_length=512)


class UpdateMeRequest(BaseModel):
    full_name: str | None = Field(default=None, max_length=100)
    current_password: str | None = Field(default=None, max_length=128)
    new_password: str | None = Field(default=None, min_length=8, max_length=128)

    _new_password = field_validator("new_password")(_check_password_bytes)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str | None
    created_at: datetime


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut
