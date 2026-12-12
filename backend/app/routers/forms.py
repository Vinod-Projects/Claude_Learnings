"""Forms routes: CRUD and duplicate for feedback forms (all scoped to the current user)."""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db
from app.models import User
from app.schemas.form import FormCreate, FormOut, FormSummary, FormUpdate
from app.services import form_service

router = APIRouter(prefix="/forms", tags=["forms"])


@router.get("", response_model=list[FormSummary])
def list_forms(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> list[FormSummary]:
    return form_service.list_forms(db, current_user.id)


@router.post("", response_model=FormOut, status_code=status.HTTP_201_CREATED)
def create_form(
    payload: FormCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FormOut:
    form = form_service.create_form(db, current_user.id, payload)
    return form_service.to_form_out(form)


@router.get("/{form_id}", response_model=FormOut)
def get_form(
    form_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FormOut:
    form = form_service.get_owned_form(db, form_id, current_user.id)
    return form_service.to_form_out(form)


@router.put("/{form_id}", response_model=FormOut)
def update_form(
    form_id: int,
    payload: FormUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FormOut:
    form = form_service.update_form(db, form_id, current_user.id, payload)
    return form_service.to_form_out(form)


@router.delete("/{form_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_form(
    form_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    form_service.delete_form(db, form_id, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{form_id}/duplicate", response_model=FormOut, status_code=status.HTTP_201_CREATED)
def duplicate_form(
    form_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FormOut:
    form = form_service.duplicate_form(db, form_id, current_user.id)
    return form_service.to_form_out(form)
