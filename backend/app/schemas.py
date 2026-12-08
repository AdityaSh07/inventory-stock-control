"""Request and response bodies of the API."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 128


def normalise_email(value: str) -> str:
    return value.strip().lower()


def strip_text(value: object) -> object:
    """Trim surrounding spaces from text input before length checks run."""
    return value.strip() if isinstance(value, str) else value


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

class LoginRequest(BaseModel):
    email: EmailStr
    # No minimum here: login only checks the password, the length rule applies when one is set.
    password: str = Field(min_length=1, max_length=PASSWORD_MAX_LENGTH)

    _normalise = field_validator("email", mode="before")(normalise_email)


class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)

    _normalise = field_validator("email", mode="before")(normalise_email)
    _strip = field_validator("full_name", mode="before")(strip_text)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: str
    is_active: bool


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

class CategoryIn(BaseModel):
    """Body for creating or renaming a category."""

    name: str = Field(min_length=1, max_length=100)

    _strip = field_validator("name", mode="before")(strip_text)


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    created_at: datetime


# ---------------------------------------------------------------------------
# Locations
# ---------------------------------------------------------------------------

def normalise_code(value: object) -> object:
    """Trim and uppercase a location code, e.g. ' wh1 ' -> 'WH1'."""
    return value.strip().upper() if isinstance(value, str) else value


class LocationCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    code: str = Field(min_length=1, max_length=20, pattern=r"^[A-Z0-9-]+$")

    _strip = field_validator("name", mode="before")(strip_text)
    _normalise = field_validator("code", mode="before")(normalise_code)


class LocationRename(BaseModel):
    """Only the name can change; the code is fixed because CSV files refer to it."""

    name: str = Field(min_length=1, max_length=100)

    _strip = field_validator("name", mode="before")(strip_text)


class LocationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    code: str
    created_at: datetime
