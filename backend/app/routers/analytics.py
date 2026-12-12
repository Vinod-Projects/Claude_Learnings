"""Analytics routes: overview, trends, topics, recent-negative.

All endpoints take optional ``form_id``, ``date_from`` and ``date_to`` (ISO dates,
inclusive; default the last 30 days including today, UTC) and only ever aggregate the
current user's forms. Another user's ``form_id`` is a 404.
"""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db
from app.models import User
from app.schemas.analytics import AnalyticsOverview, AnalyticsTopics, AnalyticsTrends
from app.schemas.response import ResponseSummary
from app.services import analytics_service
from app.services.analytics_service import AnalyticsScope, InvalidDateRangeError
from app.services.form_service import get_owned_form

router = APIRouter(prefix="/analytics", tags=["analytics"])


def analytics_scope(
    form_id: Annotated[int | None, Query(description="Limit to one of my forms")] = None,
    date_from: Annotated[date | None, Query(description="First day (inclusive, UTC)")] = None,
    date_to: Annotated[date | None, Query(description="Last day (inclusive, UTC)")] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AnalyticsScope:
    """Validate the shared query params and resolve them into an ``AnalyticsScope``."""
    try:
        start, end = analytics_service.resolve_date_range(date_from, date_to)
    except InvalidDateRangeError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if form_id is not None:
        get_owned_form(db, form_id, current_user.id)  # 404 unless it is mine
    return AnalyticsScope(user_id=current_user.id, form_id=form_id, date_from=start, date_to=end)


@router.get("/overview", response_model=AnalyticsOverview)
def get_overview(
    scope: AnalyticsScope = Depends(analytics_scope),
    db: Session = Depends(get_db),
) -> AnalyticsOverview:
    """Totals, average rating, NPS, sentiment split and change vs the previous period."""
    return analytics_service.get_overview(db, scope)


@router.get("/trends", response_model=AnalyticsTrends)
def get_trends(
    scope: AnalyticsScope = Depends(analytics_scope),
    db: Session = Depends(get_db),
) -> AnalyticsTrends:
    """One zero-filled point per day with response and sentiment counts."""
    return analytics_service.get_trends(db, scope)


@router.get("/topics", response_model=AnalyticsTopics)
def get_topics(
    scope: AnalyticsScope = Depends(analytics_scope),
    db: Session = Depends(get_db),
) -> AnalyticsTopics:
    """Top 10 AI-extracted topics with their sentiment breakdown."""
    return analytics_service.get_topics(db, scope)


@router.get("/recent-negative", response_model=list[ResponseSummary])
def get_recent_negative(
    limit: Annotated[int, Query(ge=1, le=20)] = 5,
    scope: AnalyticsScope = Depends(analytics_scope),
    db: Session = Depends(get_db),
) -> list[ResponseSummary]:
    """Newest negative responses in the period."""
    return analytics_service.get_recent_negative(db, scope, limit)
