"""Form question model and question types."""

import enum
from typing import TYPE_CHECKING, Any

from sqlalchemy import Boolean, ForeignKey, Integer, String, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import JSONType, str_enum

if TYPE_CHECKING:
    from app.models.form import Form


class QuestionType(str, enum.Enum):
    """Supported question types."""

    RATING = "rating"
    NPS = "nps"
    SHORT_TEXT = "short_text"
    LONG_TEXT = "long_text"
    SINGLE_CHOICE = "single_choice"
    MULTI_CHOICE = "multi_choice"


CHOICE_QUESTION_TYPES = frozenset({QuestionType.SINGLE_CHOICE, QuestionType.MULTI_CHOICE})
TEXT_QUESTION_TYPES = frozenset({QuestionType.SHORT_TEXT, QuestionType.LONG_TEXT})


class Question(Base):
    """A question on a form.

    Questions removed from a form that already has answers are archived
    (``is_archived=True``) instead of deleted so old answers stay readable.
    """

    __tablename__ = "questions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    form_id: Mapped[int] = mapped_column(
        ForeignKey("forms.id", ondelete="CASCADE"), index=True, nullable=False
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    type: Mapped[QuestionType] = mapped_column(
        str_enum(QuestionType, "question_type"), nullable=False
    )
    label: Mapped[str] = mapped_column(String(200), nullable=False)
    help_text: Mapped[str | None] = mapped_column(String(500), nullable=True)
    required: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false()
    )
    # list[str] of choice options for single/multi choice, else NULL.
    options: Mapped[list[Any] | None] = mapped_column(JSONType, nullable=True)
    is_archived: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false()
    )

    form: Mapped["Form"] = relationship(back_populates="questions")

    def __repr__(self) -> str:
        return f"<Question id={self.id} form_id={self.form_id} type={self.type.value}>"
