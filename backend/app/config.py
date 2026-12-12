"""Application settings loaded from environment variables and ``backend/.env``."""

from pathlib import Path
from typing import Annotated

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    ENVIRONMENT: str = "development"
    DATABASE_URL: str = "sqlite:///./feedbackhub.db"
    SECRET_KEY: str = "dev-only-secret-change-me-in-production-0123456789"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    IP_HASH_SALT: str = "dev-salt-change-me"
    PUBLIC_APP_URL: str = "http://localhost:5173"
    CORS_ORIGINS: Annotated[list[str], NoDecode] = [
        "http://localhost:5173",
        "http://localhost:3000",
    ]
    ANTHROPIC_API_KEY: str | None = None
    ANTHROPIC_MODEL: str = "claude-opus-5-5"
    RATE_LIMIT_ENABLED: bool = True
    # Max concurrent Claude classify calls per process (event loop).
    SENTIMENT_MAX_CONCURRENCY: int = Field(default=4, ge=1)
    # Max responses per account analysed by Claude per UTC day; beyond it they are skipped.
    SENTIMENT_DAILY_LIMIT_PER_USER: int = Field(default=500, ge=0)

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _split_cors_origins(cls, value: object) -> object:
        """Accept a comma-separated string (as found in env files) or a list."""
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @model_validator(mode="after")
    def _require_real_secrets_in_production(self) -> "Settings":
        """Outside development/test, refuse the development defaults or a short key."""
        if self.ENVIRONMENT not in {"development", "test"}:
            if self.SECRET_KEY.startswith("dev-") or len(self.SECRET_KEY) < 32:
                raise ValueError("Set SECRET_KEY to a random value of at least 32 characters")
            if self.IP_HASH_SALT.startswith("dev-"):
                raise ValueError("Set IP_HASH_SALT to a random value in production")
        return self


settings = Settings()
