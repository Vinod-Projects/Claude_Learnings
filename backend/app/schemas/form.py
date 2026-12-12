"""Pydantic schemas for forms and questions (see contracts section 3 "Forms")."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.models import CHOICE_QUESTION_TYPES, DEFAULT_THANK_YOU_MESSAGE, QuestionType

FormTemplateName = Literal["blank", "restaurant", "retail", "service", "event"]

MAX_QUESTIONS = 20
MIN_OPTIONS = 2
MAX_OPTIONS = 10

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
ThankYou = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
HelpText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
Option = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


def _blank_to_none(value: str | None) -> str | None:
    if value is None:
        return None
    return value or None


class QuestionIn(BaseModel):
    """Question in a create/update payload (``id`` given + owned by the form = update in place)."""

    id: int | None = None
    position: int | None = Field(default=None, ge=0)
    type: QuestionType
    label: Label
    help_text: HelpText | None = None
    required: bool = False
    options: list[Option] | None = None

    @field_validator("help_text")
    @classmethod
    def help_blank(cls, value: str | None) -> str | None:
        return _blank_to_none(value)

    @model_validator(mode="after")
    def check_options(self) -> "QuestionIn":
        if self.type in CHOICE_QUESTION_TYPES:
            if self.options is None or not MIN_OPTIONS <= len(self.options) <= MAX_OPTIONS:
                raise ValueError(
                    f"Choice questions need between {MIN_OPTIONS} and {MAX_OPTIONS} options"
                )
            if len({o.casefold() for o in self.options}) != len(self.options):
                raise ValueError("Options must be unique")
        elif self.options is not None:
            raise ValueError("Options are only allowed for choice questions")
        return self


QuestionList = Annotated[list[QuestionIn], Field(min_length=1, max_length=MAX_QUESTIONS)]


class QuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    position: int
    type: QuestionType
    label: str
    help_text: str | None
    required: bool
    options: list[str] | None


class FormCreate(BaseModel):
    title: Title
    description: Description | None = None
    thank_you_message: ThankYou = DEFAULT_THANK_YOU_MESSAGE
    collect_contact: bool = False
    template: FormTemplateName = "blank"
    questions: QuestionList | None = None

    @field_validator("description")
    @classmethod
    def description_blank(cls, value: str | None) -> str | None:
        return _blank_to_none(value)


class FormUpdate(BaseModel):
    title: Title
    description: Description | None = None
    thank_you_message: ThankYou = DEFAULT_THANK_YOU_MESSAGE
    is_active: bool = True
    collect_contact: bool = False
    questions: QuestionList

    @field_validator("description")
    @classmethod
    def description_blank(cls, value: str | None) -> str | None:
        return _blank_to_none(value)

    @model_validator(mode="after")
    def unique_ids(self) -> "FormUpdate":
        ids = [q.id for q in self.questions if q.id is not None]
        if len(ids) != len(set(ids)):
            raise ValueError("Question ids must be unique")
        return self


class FormOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    public_id: str
    title: str
    description: str | None
    thank_you_message: str
    is_active: bool
    collect_contact: bool
    created_at: datetime
    updated_at: datetime
    questions: list[QuestionOut]


class FormSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    public_id: str
    title: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    question_count: int
    response_count: int
    last_response_at: datetime | None
