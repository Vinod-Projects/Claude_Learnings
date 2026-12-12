"""Schemas for the Sharing module."""

from pydantic import BaseModel


class ShareInfo(BaseModel):
    """Public link and absolute API URLs of the form's QR images."""

    public_url: str
    qr_png_url: str
    qr_svg_url: str
