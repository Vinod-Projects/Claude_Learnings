"""Schemas for public submission and owner-facing responses (contract section 3,
"Public + responses")."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, EmailStr, Field, Strict, field_validator

from app.models import QuestionType, ResponseSource, SentimentLabel, SentimentStatus

MAX_ANSWERS = 50
EXCERPT_LENGTH = 140

StrictInt = Annotated[int, Strict()]


def _blank_to_none(value: object) -> object:
    if isinstance(value, str):
        stripped = value.strip()
        return stripped or None
    return value


# --------------------------------------------------------------------------- #
# Public submission                                                           #
# --------------------------------------------------------------------------- #


class AnswerIn(BaseModel):
    """One answer in a submission. Exactly the field matching the question type is used."""

    question_id: StrictInt
    value_text: str | None = Field(default=None, max_length=10_000)
    value_number: StrictInt | None = None
    value_choices: list[Annotated[str, Field(max_length=200)]] | None = Field(
        default=None, max_length=20
    )


class SubmitRequest(BaseModel):
    """Body of ``POST /public/forms/{public_id}/responses``.

    ``website`` is a honeypot: humans never see it, so a non-empty value means a bot.
    """

    answers: list[AnswerIn] = Field(max_length=MAX_ANSWERS)
    respondent_name: str | None = Field(default=None, max_length=100)
    respondent_email: EmailStr | None = Field(default=None, max_length=255)
    source: ResponseSource = ResponseSource.LINK
    website: str | None = Field(default=None, max_length=500)

    _name = field_validator("respondent_name", mode="before")(_blank_to_none)
    _email = field_validator("respondent_email", mode="before")(_blank_to_none)


class SubmitResult(BaseModel):
    thank_you_message: str


class PublicQuestion(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    position: int
    type: QuestionType
    label: str
    help_text: str | None
    required: bool
    options: list[str] | None


class PublicForm(BaseModel):
    """What a respondent sees: no owner data, no archived questions."""

    public_id: str
    title: str
    description: str | None
    collect_contact: bool
    questions: list[PublicQuestion]


# --------------------------------------------------------------------------- #
# Owner-facing responses                                                      #
# --------------------------------------------------------------------------- #


class ResponseSummary(BaseModel):
    """A response row (list views, analytics "recent negative")."""

    id: int
    form_id: int
    form_title: str
    submitted_at: datetime
    source: ResponseSource | None
    respondent_name: str | None
    sentiment_status: SentimentStatus
    sentiment_label: SentimentLabel | None
    sentiment_score: float | None
    sentiment_summary: str | None
    rating: int | None
    nps: int | None
    excerpt: str | None


class AnswerOut(BaseModel):
    question_id: int
    question_label: str
    question_type: QuestionType
    value_text: str | None
    value_number: int | None
    value_choices: list[str] | None


class ResponseDetail(ResponseSummary):
    respondent_email: str | None
    key_topics: list[str] | None
    analyzed_at: datetime | None
    answers: list[AnswerOut]


class ResponsePage(BaseModel):
    items: list[ResponseSummary]
    total: int
    page: int
    page_size: int
