"""Structured output model for Claude sentiment classification."""

from typing import Literal

from pydantic import BaseModel, Field

SentimentLabelLiteral = Literal["positive", "neutral", "negative", "mixed"]


class SentimentResult(BaseModel):
    """What Claude returns for one piece of customer feedback."""

    label: SentimentLabelLiteral = Field(
        description="Overall sentiment of the feedback.",
    )
    score: float = Field(
        ge=-1.0,
        le=1.0,
        description="Sentiment score from -1 (very negative) to 1 (very positive).",
    )
    summary: str = Field(
        max_length=200,
        description="One neutral sentence, in the third person, summarising the feedback.",
    )
    topics: list[str] = Field(
        max_length=5,
        description="Up to 5 short lowercase noun phrases about the business.",
    )
