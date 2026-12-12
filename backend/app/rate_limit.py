"""Shared slowapi rate limiter, keyed by client IP.

Usage in a router::

    from fastapi import Request
    from app.rate_limit import limiter

    @router.post("/...")
    @limiter.limit("10/minute")
    def handler(request: Request, ...): ...

The endpoint must accept a ``request: Request`` parameter. Tests may toggle
``limiter.enabled`` (initialised from ``settings.RATE_LIMIT_ENABLED``).
"""

from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import settings

limiter = Limiter(key_func=get_remote_address, enabled=settings.RATE_LIMIT_ENABLED)
