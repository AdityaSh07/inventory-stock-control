"""Setting and clearing the auth cookies."""

from datetime import datetime, timezone

from fastapi import Response

from app.config import settings
from app.services.auth import IssuedTokens


def _cookie_options() -> dict:
    return {
        "httponly": settings.cookie_httponly,
        "secure": settings.cookie_secure,
        "samesite": settings.cookie_samesite,
        "domain": settings.cookie_domain,
    }


def set_auth_cookies(response: Response, tokens: IssuedTokens) -> None:
    """Access cookie lives as long as the JWT; refresh cookie until the session's absolute expiry."""
    response.set_cookie(
        settings.access_cookie_name,
        tokens.access_token,
        max_age=settings.access_token_minutes * 60,
        path="/",
        **_cookie_options(),
    )
    if tokens.refresh_token is None:
        return  # the browser keeps the refresh cookie it already has
    refresh_seconds = int((tokens.refresh_expires_at - datetime.now(timezone.utc)).total_seconds())
    response.set_cookie(
        settings.refresh_cookie_name,
        tokens.refresh_token,
        max_age=max(refresh_seconds, 0),
        path=settings.refresh_cookie_path,
        **_cookie_options(),
    )


def clear_auth_cookies(response: Response) -> None:
    """Delete both cookies (path and domain must match how they were set)."""
    options = _cookie_options()
    response.delete_cookie(settings.access_cookie_name, path="/", **options)
    response.delete_cookie(settings.refresh_cookie_name, path=settings.refresh_cookie_path, **options)
