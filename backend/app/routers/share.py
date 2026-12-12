"""Sharing routes: /forms/{id}/share and /forms/{id}/qr."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db
from app.models import User
from app.schemas.share import ShareInfo
from app.services import qr_service
from app.services.form_service import get_owned_form
from app.services.qr_service import QrFormat

router = APIRouter(prefix="/forms", tags=["share"])


@router.get("/{form_id}/share", response_model=ShareInfo)
def get_share_info(
    form_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ShareInfo:
    """Public link plus absolute URLs of the PNG and SVG QR codes."""
    form = get_owned_form(db, form_id, current_user.id)
    qr_url = request.url_for("get_form_qr", form_id=form.id)
    return ShareInfo(
        public_url=qr_service.build_public_url(form.public_id),
        qr_png_url=str(qr_url.include_query_params(format="png")),
        qr_svg_url=str(qr_url.include_query_params(format="svg")),
    )


@router.get(
    "/{form_id}/qr",
    name="get_form_qr",
    response_class=Response,
    responses={
        200: {
            "content": {"image/png": {}, "image/svg+xml": {}},
            "description": "QR code image (download)",
        }
    },
)
def get_form_qr(
    form_id: int,
    format: Annotated[QrFormat, Query(description="Image format")] = "png",
    scale: Annotated[int, Query(ge=1, le=20, description="Pixels per module")] = 10,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    """QR code encoding ``{public_url}?src=qr`` as a downloadable PNG or SVG."""
    form = get_owned_form(db, form_id, current_user.id)
    content = qr_service.make_qr(qr_service.build_qr_target(form.public_id), format, scale)
    filename = f"feedbackhub-{form.public_id}.{format}"
    return Response(
        content=content,
        media_type=qr_service.MEDIA_TYPES[format],
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "private, max-age=300",
        },
    )
