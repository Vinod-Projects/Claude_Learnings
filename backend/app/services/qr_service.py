"""QR code generation and public-link helpers for the Sharing module."""

import io
from typing import Literal

import segno

from app.config import settings

QrFormat = Literal["png", "svg"]

QR_DARK_COLOR = "#1e1b4b"
QR_LIGHT_COLOR = "#ffffff"
QR_BORDER = 2

MEDIA_TYPES: dict[str, str] = {
    "png": "image/png",
    "svg": "image/svg+xml",
}


def build_public_url(public_id: str) -> str:
    """Public respondent URL for a form, e.g. ``https://app.example.com/f/abc123``."""
    return f"{settings.PUBLIC_APP_URL.rstrip('/')}/f/{public_id}"


def build_qr_target(public_id: str) -> str:
    """URL encoded in the QR code; ``src=qr`` lets responses be attributed to QR scans."""
    return f"{build_public_url(public_id)}?src=qr"


def make_qr(data: str, fmt: QrFormat, scale: int) -> bytes:
    """Render ``data`` as a QR code (error correction M) and return PNG or SVG bytes."""
    qr = segno.make(data, error="m")
    buffer = io.BytesIO()
    qr.save(
        buffer,
        kind=fmt,
        scale=scale,
        border=QR_BORDER,
        dark=QR_DARK_COLOR,
        light=QR_LIGHT_COLOR,
    )
    return buffer.getvalue()
