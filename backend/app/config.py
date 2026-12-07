"""Application settings, read from environment variables or the root .env file."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Path of the .env file at the repository root.
ROOT_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT_ENV_FILE, extra="ignore")

    database_url: str  # e.g. postgresql+asyncpg://user:password@localhost:5432/busy


settings = Settings()
