"""Request and response bodies of the API."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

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


# ---------------------------------------------------------------------------
# Items
# ---------------------------------------------------------------------------

SKU_PATTERN = r"^[A-Z0-9._-]+$"
# Postgres integer tops out at about 2.1 billion; larger values would fail in the database.
REORDER_LEVEL_MAX = 1_000_000_000


class ItemCreate(BaseModel):
    sku: str = Field(min_length=1, max_length=50, pattern=SKU_PATTERN)
    name: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    unit: str = Field(min_length=1, max_length=20)
    reorder_level: int = Field(ge=0, le=REORDER_LEVEL_MAX)
    category_id: int

    _normalise_sku = field_validator("sku", mode="before")(normalise_code)
    _strip = field_validator("name", "description", "unit", mode="before")(strip_text)


class ItemUpdate(BaseModel):
    """Only the fields sent are changed. The SKU cannot change, so sending it (or any unknown
    field) is rejected instead of silently ignored."""

    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    unit: str | None = Field(default=None, min_length=1, max_length=20)
    reorder_level: int | None = Field(default=None, ge=0, le=REORDER_LEVEL_MAX)
    category_id: int | None = None

    _strip = field_validator("name", "description", "unit", mode="before")(strip_text)

    @model_validator(mode="after")
    def _reject_nulls(self) -> "ItemUpdate":
        """A field may be left out, but not sent as null: every item field is required."""
        nulls = sorted(f for f in self.model_fields_set if getattr(self, f) is None)
        if nulls:
            raise ValueError(f"{', '.join(nulls)} cannot be null")
        return self


class ItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sku: str
    name: str
    description: str
    unit: str
    reorder_level: int
    category_id: int
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Item timeline
# ---------------------------------------------------------------------------

class NoteIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)

    _strip = field_validator("body", mode="before")(strip_text)


class TimelineEntryOut(BaseModel):
    """One timeline row: created, field_changed, note, archived or restored."""

    id: int
    kind: str
    field: str | None
    old_value: str | None
    new_value: str | None
    body: str | None
    actor_id: int
    actor_name: str
    created_at: datetime


# ---------------------------------------------------------------------------
# Stock movements
# ---------------------------------------------------------------------------

# Postgres integer tops out at about 2.1 billion.
QUANTITY_MAX = 1_000_000_000


def blank_to_none(value: object) -> object:
    """Trim optional text; an empty result counts as not given."""
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


class MovementIn(BaseModel):
    """Quantity is positive; only an adjustment is signed (+ found, - lost or damaged)."""

    kind: Literal["receipt", "issue", "transfer", "adjustment"]
    quantity: int = Field(ge=-QUANTITY_MAX, le=QUANTITY_MAX)
    location_id: int  # for a transfer: the source
    to_location_id: int | None = None  # transfers only: the destination
    reason: str | None = Field(default=None, max_length=500)  # required for adjustments
    note: str | None = Field(default=None, max_length=2000)

    _blank_to_none = field_validator("reason", "note", mode="before")(blank_to_none)

    @model_validator(mode="after")
    def _check_shape(self) -> "MovementIn":
        """Same rules as the database CHECKs, so the client gets a readable 422 first."""
        if self.kind == "adjustment":
            if self.quantity == 0:
                raise ValueError("An adjustment quantity cannot be zero")
            if self.reason is None:
                raise ValueError("An adjustment needs a reason")
        elif self.quantity <= 0:
            raise ValueError("Quantity must be greater than zero")
        if self.kind == "transfer":
            if self.to_location_id is None:
                raise ValueError("A transfer needs a destination (to_location_id)")
            if self.to_location_id == self.location_id:
                raise ValueError("A transfer must go to a different location")
        elif self.to_location_id is not None:
            raise ValueError("Only a transfer has a destination")
        return self


class MovementOut(BaseModel):
    id: int
    item_id: int
    kind: str
    quantity: int
    location_id: int
    to_location_id: int | None
    reason: str | None
    note: str | None
    created_by: int
    created_by_name: str
    created_at: datetime


class LocationStockOut(BaseModel):
    location_id: int
    name: str
    code: str
    on_hand: int


class ItemStockOut(BaseModel):
    item_id: int
    total: int
    locations: list[LocationStockOut]
