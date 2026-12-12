"""Public (unauthenticated) routes: fetch a public form and submit a response."""

import logging

from fastapi import APIRouter, BackgroundTasks, Depends, Request, status
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session

from app.dependencies import get_db
from app.rate_limit import limiter
from app.schemas.response import PublicForm, SubmitRequest, SubmitResult
from app.services import response_service
from app.tasks import analyze_response

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/public", tags=["public"])


def submission_rate_key(request: Request) -> str:
    """Rate-limit key: client IP + the form's public id (10/minute per IP per form)."""
    public_id = request.path_params.get("public_id", "")
    return f"{get_remote_address(request)}|{public_id}"


@router.get("/forms/{public_id}", response_model=PublicForm)
def get_public_form(public_id: str, db: Session = Depends(get_db)) -> PublicForm:
    """Form as shown to respondents; 404 unknown, 410 inactive."""
    form = response_service.get_public_form_model(db, public_id)
    return response_service.to_public_form(form)


@router.post(
    "/forms/{public_id}/responses",
    response_model=SubmitResult,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("10/minute", key_func=submission_rate_key)
def submit_response(
    request: Request,
    public_id: str,
    payload: SubmitRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> SubmitResult:
    """Store an anonymous submission and queue sentiment analysis."""
    form = response_service.get_public_form_model(db, public_id)
    result = SubmitResult(thank_you_message=form.thank_you_message)
    if payload.website:
        logger.info("Honeypot triggered on form %s; submission discarded", form.id)
        return result
    client_ip = request.client.host if request.client else None
    response = response_service.create_response(db, form, payload, client_ip)
    background_tasks.add_task(analyze_response, response.id)
    return result
