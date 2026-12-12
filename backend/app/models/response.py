"""Form response model with AI sentiment fields."""

import enum
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import CheckConstraint, Float, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import JSONType, UTCDateTime, str_enum, utcnow

if TYPE_CHECKING:
    from app.models.answer import Answer
    from app.models.form import Form


class ResponseSource(str, enum.Enum):
    """How the respondent reached the form."""

    QR = "qr"
    LINK = "link"


class SentimentStatus(str, enum.Enum):
    """Sentiment analysis lifecycle."""

    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"
    SKIPPED = "skipped"


class SentimentLabel(str, enum.Enum):
    """Overall sentiment of a response."""

    POSITIVE = "positive"
    NEUTRAL = "neutral"
    NEGATIVE = "negative"
    MIXED = "mixed"


class Response(Base):
    """One anonymous submission of a form."""

    __tablename__ = "responses"
    __table_args__ = (
        Index("ix_responses_form_id_submitted_at", "form_id", "submitted_at"),
        CheckConstraint(
            "sentiment_score IS NULL OR (sentiment_score >= -1.0 AND sentiment_score <= 1.0)",
            name="sentiment_score_range",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # Indexed through the composite (form_id, submitted_at) index.
    form_id: Mapped[int] = mapped_column(ForeignKey("forms.id", ondelete="CASCADE"), nullable=False)
    source: Mapped[ResponseSource] = mapped_column(
        str_enum(ResponseSource, "response_source"),
        nullable=False,
        default=ResponseSource.LINK,
        server_default=ResponseSource.LINK.value,
    )
    submitted_at: Mapped[datetime] = mapped_column(
        UTCDateTime(), nullable=False, index=True, default=utcnow, server_default=func.now()
    )
    respondent_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    respondent_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Salted SHA-256 hex of the client IP; never the raw IP.
    ip_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)

    sentiment_status: Mapped[SentimentStatus] = mapped_column(
        str_enum(SentimentStatus, "sentiment_status"),
        nullable=False,
        index=True,
        default=SentimentStatus.PENDING,
        server_default=SentimentStatus.PENDING.value,
    )
    sentiment_label: Mapped[SentimentLabel | None] = mapped_column(
        str_enum(SentimentLabel, "sentiment_label"), nullable=True, index=True
    )
    sentiment_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    sentiment_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    # list[str] of up to 5 lowercase topics.
    key_topics: Mapped[list[Any] | None] = mapped_column(JSONType, nullable=True)
    analyzed_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)

    form: Mapped["Form"] = relationship(back_populates="responses")
    answers: Mapped[list["Answer"]] = relationship(
        back_populates="response",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Answer.id",
    )

    def __repr__(self) -> str:
        return f"<Response id={self.id} form_id={self.form_id}>"
