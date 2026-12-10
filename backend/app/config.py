"""Application settings, read from environment variables or the root .env file."""

from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

# Path of the .env file at the repository root.
ROOT_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT_ENV_FILE, extra="ignore")

    database_url: str  # e.g. postgresql+asyncpg://user:password@localhost:5432/busy

    jwt_secret: str = Field(min_length=32)  # key that signs access tokens
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 7
    # How long a refresh token still works after being swapped for a new one, so two browser tabs
    # refreshing at the same moment are not mistaken for a stolen token.
    refresh_grace_seconds: int = 10

    # Auth cookies. Defaults are relaxed for local development over plain http.
    # TODO before deploy: COOKIE_HTTPONLY=true, COOKIE_SECURE=true, and
    # COOKIE_SAMESITE=lax (same site) or none (cross-site, needs Secure + CSRF protection).
    access_cookie_name: str = "access_token"
    refresh_cookie_name: str = "refresh_token"
    refresh_cookie_path: str = "/auth"  # refresh cookie is only sent to /auth/* endpoints
    cookie_httponly: bool = False
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cookie_domain: str | None = None

    # Where "today" and "this week" (from Monday) begin on the dashboard. Postgres does the
    # time-zone math, so any name Postgres knows works (e.g. Asia/Kolkata = IST, UTC).
    app_timezone: str = "Asia/Kolkata"


settings = Settings()
