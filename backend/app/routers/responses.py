"""Owner response routes: list a form's responses, view, delete, and re-analyze one."""

from datetime import date

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, status
from fastapi import Response as HTTPResponse
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db
from app.models import SentimentLabel, User
from app.rate_limit import limiter
from app.schemas.response import ResponseDetail, ResponsePage
from app.services import response_service
from app.services.form_service import get_owned_form
from app.tasks import analyze_response, is_analysis_in_flight

router = APIRouter(tags=["responses"])


@router.get("/forms/{form_id}/responses", response_model=ResponsePage)
def list_form_responses(
    form_id: int,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    sentiment: SentimentLabel | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    min_rating: int | None = Query(None, ge=1, le=5),
    q: str | None = Query(None, max_length=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ResponsePage:
    """Newest-first, paginated responses of one of my forms (dates are inclusive, UTC)."""
    form = get_owned_form(db, form_id, user.id)
    filters = response_service.ResponseFilters(
        sentiment=sentiment, date_from=date_from, date_to=date_to, min_rating=min_rating, q=q
    )
    return response_service.list_responses(db, form, filters, page, page_size)


@router.get("/responses/{response_id}", response_model=ResponseDetail)
def get_response(
    response_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ResponseDetail:
    response = response_service.get_owned_response(db, response_id, user.id)
    return response_service.build_response_detail(response)


@router.delete("/responses/{response_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_response(
    response_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> HTTPResponse:
    response = response_service.get_owned_response(db, response_id, user.id)
    response_service.delete_response(db, response)
    return HTTPResponse(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/responses/{response_id}/analyze",
    response_model=ResponseDetail,
    status_code=status.HTTP_202_ACCEPTED,
)
@limiter.limit("5/minute")
def reanalyze_response(
    request: Request,
    response_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ResponseDetail:
    """Reset sentiment to pending and queue a fresh analysis (409 if one is under way)."""
    response = response_service.get_owned_response(db, response_id, user.id)
    response_service.ensure_not_analyzing(response, running=is_analysis_in_flight(response.id))
    response_service.reset_sentiment(db, response)
    background_tasks.add_task(analyze_response, response.id)
    return response_service.build_response_detail(response)
