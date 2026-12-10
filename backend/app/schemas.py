"""Request and response bodies of the API."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 128


def normalise_email(value: str) -> str:
    return value.strip().lower()


def strip_text(value: object) -> object:
    """Trim surrounding spaces from text input before length checks run."""
    return value.strip() if isinstance(value, str) else value


def blank_to_none(value: object) -> object:
    """Trim optional text; an empty result counts as not given."""
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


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


# Keeps the row offset ((page - 1) * page_size) far inside what the database accepts;
# without a cap, a huge page number crashed the query with a 500.
PAGE_MAX = 1_000_000


class ItemListQuery(BaseModel):
    """Query string of GET /items. Unknown parameters are rejected, so a typo such as
    ?categroy_id=3 fails loudly instead of silently returning every item."""

    model_config = ConfigDict(extra="forbid")

    q: str | None = Field(default=None, max_length=200)  # searches name and SKU
    category_id: int | None = None
    location_id: int | None = None  # only items with stock above 0 at this location
    archived: Literal["active", "archived", "all"] = "active"
    low_stock: bool = False  # true: only items at or below their reorder level
    sort: Literal["name", "on_hand", "reorder_level"] = "name"
    order: Literal["asc", "desc"] = "asc"
    page: int = Field(default=1, ge=1, le=PAGE_MAX)
    page_size: int = Field(default=25, ge=1, le=100)

    _blank_to_none = field_validator("q", mode="before")(blank_to_none)

    @model_validator(mode="before")
    @classmethod
    def _drop_blank_values(cls, data: object) -> object:
        """A form sends unused filters as empty (?category_id=&low_stock=). An empty value
        means "not set", so it falls back to the default. Only known names are dropped:
        an unknown name, even with an empty value, is still rejected as a typo."""
        if isinstance(data, dict):
            return {
                key: value
                for key, value in data.items()
                if not (key in cls.model_fields and isinstance(value, str) and not value.strip())
            }
        return data


class ItemListRow(BaseModel):
    id: int
    sku: str
    name: str
    unit: str
    reorder_level: int
    category_id: int
    category_name: str
    archived_at: datetime | None
    on_hand: int  # summed across every location
    at_or_below_reorder: bool
    location_on_hand: int | None = None  # only when filtering by location


class ItemListOut(BaseModel):
    items: list[ItemListRow]
    total: int  # matches across all pages
    page: int
    page_size: int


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


# ---------------------------------------------------------------------------
# CSV import
# ---------------------------------------------------------------------------

class ImportRowError(BaseModel):
    row: int  # as in Excel: the header is row 1
    sku: str  # as written in the file
    error: str


class ImportReportOut(BaseModel):
    total_rows: int  # not counting the header and blank rows
    imported: int
    failed: int
    errors: list[ImportRowError]


# ---------------------------------------------------------------------------
# Low-stock alerts
# ---------------------------------------------------------------------------

class AlertOut(BaseModel):
    """An item whose total on hand is at or below its reorder level, not archived, not dismissed."""

    item_id: int
    sku: str
    name: str
    unit: str
    category_id: int
    category_name: str
    on_hand: int  # summed across every location
    reorder_level: int


class AlertCountOut(BaseModel):
    count: int


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------

class DashboardHeadlineOut(BaseModel):
    active_items: int  # not archived
    at_or_below_reorder: int  # active items whose total is <= reorder level, dismissed or not
    movements_today: int  # since midnight in the app time zone
    items_moved_this_week: int  # distinct items, since Monday 00:00 in the app time zone


class UnitQuantityOut(BaseModel):
    unit: str  # lower-cased, so "PCS" and "pcs" are one line
    on_hand: int


class CategoryStockOut(BaseModel):
    """Stock of active items in one category. Quantities are per unit: adding pieces to
    kilograms would give a meaningless number."""

    category_id: int
    name: str
    items_in_stock: int  # active items with total on hand above 0
    quantities: list[UnitQuantityOut]


class LocationStockSummaryOut(BaseModel):
    """Stock of active items at one location, per unit."""

    location_id: int
    name: str
    code: str
    items_in_stock: int  # active items with stock above 0 at this location
    quantities: list[UnitQuantityOut]


class WeekVolumeOut(BaseModel):
    week_start: date  # a Monday, in the app time zone
    receipts: int  # number of receipt movements that week
    issues: int  # number of issue movements that week


class DashboardOut(BaseModel):
    timezone: str
    headline: DashboardHeadlineOut
    by_category: list[CategoryStockOut]
    by_location: list[LocationStockSummaryOut]
    weekly: list[WeekVolumeOut]  # the last 8 weeks, oldest first, this week last
