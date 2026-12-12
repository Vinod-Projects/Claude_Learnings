"""Analytics response schemas (contract section 3, "Analytics")."""

from datetime import date

from pydantic import BaseModel


class SentimentCounts(BaseModel):
    positive: int
    neutral: int
    negative: int
    mixed: int
    unanalyzed: int


class AnalyticsOverview(BaseModel):
    total_responses: int
    avg_rating: float | None
    nps: int | None
    positive_pct: float | None
    sentiment_counts: SentimentCounts
    responses_change_pct: float | None


class TrendPoint(BaseModel):
    date: date
    responses: int
    positive: int
    neutral: int
    negative: int
    mixed: int
    avg_rating: float | None


class AnalyticsTrends(BaseModel):
    points: list[TrendPoint]


class TopicStat(BaseModel):
    topic: str
    count: int
    positive: int
    neutral: int
    negative: int
    mixed: int


class AnalyticsTopics(BaseModel):
    topics: list[TopicStat]
