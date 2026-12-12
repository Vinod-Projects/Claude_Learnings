"""Answer model: one value for one question within a response."""

from typing import TYPE_CHECKING, Any

from sqlalchemy import ForeignKey, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import JSONType

if TYPE_CHECKING:
    from app.models.question import Question
    from app.models.response import Response


class Answer(Base):
    """An answer to a question.

    ``question_id`` has no ON DELETE action on purpose: a question with answers must
    be archived, not deleted. Deleting a whole form still works because the form's
    responses (and so their answers) are cascaded in the same statement.
    """

    __tablename__ = "answers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    response_id: Mapped[int] = mapped_column(
        ForeignKey("responses.id", ondelete="CASCADE"), index=True, nullable=False
    )
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"), index=True, nullable=False)
    value_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    value_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # list[str] of selected options for choice questions.
    value_choices: Mapped[list[Any] | None] = mapped_column(JSONType, nullable=True)

    response: Mapped["Response"] = relationship(back_populates="answers")
    question: Mapped["Question"] = relationship()

    def __repr__(self) -> str:
        return f"<Answer id={self.id} response_id={self.response_id}>"
