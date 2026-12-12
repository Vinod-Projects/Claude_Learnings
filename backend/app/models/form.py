"""Feedback form model."""

import secrets
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, ForeignKey, Integer, String, false, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin

if TYPE_CHECKING:
    from app.models.question import Question
    from app.models.response import Response
    from app.models.user import User

DEFAULT_THANK_YOU_MESSAGE = "Thank you for your feedback!"
PUBLIC_ID_LENGTH = 10


def generate_public_id() -> str:
    """Random 10-char URL-safe id used in public form links."""
    return secrets.token_urlsafe(8)[:PUBLIC_ID_LENGTH]


class Form(TimestampMixin, Base):
    """A feedback form owned by a user and shared via its ``public_id``."""

    __tablename__ = "forms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    public_id: Mapped[str] = mapped_column(
        String(16), unique=True, nullable=False, default=generate_public_id
    )
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    thank_you_message: Mapped[str] = mapped_column(
        String(300),
        nullable=False,
        default=DEFAULT_THANK_YOU_MESSAGE,
        server_default=DEFAULT_THANK_YOU_MESSAGE,
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=true()
    )
    collect_contact: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false()
    )

    user: Mapped["User"] = relationship(back_populates="forms")
    questions: Mapped[list["Question"]] = relationship(
        back_populates="form",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Question.position",
    )
    responses: Mapped[list["Response"]] = relationship(
        back_populates="form",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Response.submitted_at.desc()",
    )

    def __repr__(self) -> str:
        return f"<Form id={self.id} public_id={self.public_id}>"
