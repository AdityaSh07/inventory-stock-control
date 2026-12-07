"""Database tables and the triggers and view attached to them."""

from datetime import datetime

from sqlalchemy import (
    DDL,
    BigInteger,
    CheckConstraint,
    ForeignKey,
    Identity,
    Index,
    event,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


# ---------------------------------------------------------------------------
# Column helpers
# ---------------------------------------------------------------------------

def id_column() -> Mapped[int]:
    """bigint identity primary key."""
    return mapped_column(BigInteger, Identity(), primary_key=True)


def fk(target: str, **kwargs) -> Mapped:
    """bigint foreign key that blocks deleting a referenced row."""
    return mapped_column(BigInteger, ForeignKey(target, ondelete="RESTRICT"), **kwargs)


def created_at_column() -> Mapped[datetime]:
    """Timestamp set by the database on insert."""
    return mapped_column(server_default=func.now())


def not_blank(column: str) -> CheckConstraint:
    """CHECK that a text column is not empty or only spaces."""
    return CheckConstraint(f"btrim({column}) <> ''", name=f"{column}_not_blank")


# ---------------------------------------------------------------------------
# Users and sessions
# ---------------------------------------------------------------------------

class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('manager', 'staff')", name="role_valid"),
        not_blank("email"),
        not_blank("full_name"),
        # Case-insensitive unique email.
        Index("uq_users_email_lower", text("lower(email)"), unique=True),
    )

    id: Mapped[int] = id_column()
    email: Mapped[str]
    full_name: Mapped[str]
    password_hash: Mapped[str]  # argon2 hash
    role: Mapped[str]
    is_active: Mapped[bool] = mapped_column(server_default=text("true"))
    created_at: Mapped[datetime] = created_at_column()


class RefreshToken(Base):
    """One row per login session."""

    __tablename__ = "refresh_tokens"

    id: Mapped[int] = id_column()
    user_id: Mapped[int] = fk("users.id", index=True)
    token_hash: Mapped[str] = mapped_column(unique=True)  # SHA-256 hex of the token
    expires_at: Mapped[datetime]
    revoked_at: Mapped[datetime | None]  # NULL = still usable
    replaced_by_id: Mapped[int | None] = fk("refresh_tokens.id")  # token issued on rotation
    created_at: Mapped[datetime] = created_at_column()


# ---------------------------------------------------------------------------
# Locations and staff assignments
# ---------------------------------------------------------------------------

class Location(Base):
    __tablename__ = "locations"
    __table_args__ = (not_blank("name"), not_blank("code"))

    id: Mapped[int] = id_column()
    name: Mapped[str] = mapped_column(unique=True)
    code: Mapped[str] = mapped_column(unique=True)  # short code used in CSV files, e.g. WH1
    created_at: Mapped[datetime] = created_at_column()


class UserLocation(Base):
    """Which staff member is assigned to which location (many-to-many)."""

    __tablename__ = "user_locations"
    __table_args__ = (
        # Looks up the staff assigned to a location.
        Index("ix_user_locations_location_id", "location_id"),
    )

    user_id: Mapped[int] = fk("users.id", primary_key=True)
    location_id: Mapped[int] = fk("locations.id", primary_key=True)
    assigned_by: Mapped[int] = fk("users.id")  # manager who made the assignment
    assigned_at: Mapped[datetime] = created_at_column()


# ---------------------------------------------------------------------------
# Catalogue
# ---------------------------------------------------------------------------

class Category(Base):
    __tablename__ = "categories"
    __table_args__ = (not_blank("name"),)

    id: Mapped[int] = id_column()
    name: Mapped[str] = mapped_column(unique=True)
    created_at: Mapped[datetime] = created_at_column()


class Item(Base):
    __tablename__ = "items"
    __table_args__ = (
        CheckConstraint("reorder_level >= 0", name="reorder_level_non_negative"),
        not_blank("sku"),
        not_blank("name"),
        not_blank("unit"),
        # Case-insensitive unique SKU.
        Index("uq_items_sku_upper", text("upper(sku)"), unique=True),
    )

    id: Mapped[int] = id_column()
    sku: Mapped[str]
    name: Mapped[str]
    description: Mapped[str] = mapped_column(server_default="")
    unit: Mapped[str]  # unit of measure, e.g. pcs, box, kg
    reorder_level: Mapped[int]
    category_id: Mapped[int] = fk("categories.id", index=True)
    archived_at: Mapped[datetime | None]  # NULL = active
    created_by: Mapped[int] = fk("users.id")
    created_at: Mapped[datetime] = created_at_column()
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


# ---------------------------------------------------------------------------
# Stock ledger
# ---------------------------------------------------------------------------

class StockMovement(Base):
    """One row per receipt, issue, transfer or adjustment."""

    __tablename__ = "stock_movements"
    __table_args__ = (
        # Must stay in step with the CASE in the stock_deltas view below.
        CheckConstraint(
            "kind IN ('receipt', 'issue', 'transfer', 'adjustment')",
            name="kind_valid",
        ),
        # Adjustments are signed and non-zero; every other kind is positive.
        CheckConstraint(
            "(kind = 'adjustment' AND quantity <> 0)"
            " OR (kind <> 'adjustment' AND quantity > 0)",
            name="quantity_sign",
        ),
        # Only transfers have a destination, and it differs from the source.
        CheckConstraint(
            "(kind = 'transfer' AND to_location_id IS NOT NULL AND to_location_id <> location_id)"
            " OR (kind <> 'transfer' AND to_location_id IS NULL)",
            name="transfer_shape",
        ),
        # Adjustments need a non-blank reason.
        CheckConstraint(
            "kind <> 'adjustment' OR (reason IS NOT NULL AND btrim(reason) <> '')",
            name="adjustment_reason",
        ),
        # Movement history of an item, in order.
        Index("ix_stock_movements_item_id_id", "item_id", "id"),
        # On-hand sums at the source / main location.
        Index("ix_stock_movements_item_id_location_id", "item_id", "location_id"),
        # On-hand sums at the destination of transfers.
        Index(
            "ix_stock_movements_item_id_to_location_id",
            "item_id",
            "to_location_id",
            postgresql_where=text("kind = 'transfer'"),
        ),
        # Date-range queries for the dashboard.
        Index("ix_stock_movements_created_at", "created_at"),
    )

    id: Mapped[int] = id_column()
    item_id: Mapped[int] = fk("items.id")
    kind: Mapped[str]
    quantity: Mapped[int]
    location_id: Mapped[int] = fk("locations.id")  # for a transfer: the source
    to_location_id: Mapped[int | None] = fk("locations.id")  # transfers only: the destination
    reason: Mapped[str | None]  # required for adjustments
    note: Mapped[str | None]
    created_by: Mapped[int] = fk("users.id")
    created_at: Mapped[datetime] = created_at_column()


# ---------------------------------------------------------------------------
# Item timeline and alerts
# ---------------------------------------------------------------------------

class ItemEvent(Base):
    """Item timeline entry: creation, a field change, a note, archive or restore."""

    __tablename__ = "item_events"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('created', 'field_changed', 'note', 'archived', 'restored')",
            name="kind_valid",
        ),
        CheckConstraint("kind <> 'field_changed' OR field IS NOT NULL", name="field_required"),
        CheckConstraint(
            "kind <> 'note' OR (body IS NOT NULL AND btrim(body) <> '')",
            name="note_body_required",
        ),
        # Timeline of an item, in order.
        Index("ix_item_events_item_id_id", "item_id", "id"),
    )

    id: Mapped[int] = id_column()
    item_id: Mapped[int] = fk("items.id")
    kind: Mapped[str]
    field: Mapped[str | None]  # for field_changed: name, category, reorder_level, ...
    old_value: Mapped[str | None]
    new_value: Mapped[str | None]
    body: Mapped[str | None]  # for note: the note text
    actor_id: Mapped[int] = fk("users.id")
    created_at: Mapped[datetime] = created_at_column()


class LowStockDismissal(Base):
    """A manager's dismissal of an item's low-stock alert."""

    __tablename__ = "low_stock_dismissals"
    __table_args__ = (
        # At most one active (not cleared) dismissal per item.
        Index(
            "uq_low_stock_dismissals_active_item",
            "item_id",
            unique=True,
            postgresql_where=text("cleared_at IS NULL"),
        ),
    )

    id: Mapped[int] = id_column()
    item_id: Mapped[int] = fk("items.id")
    dismissed_by: Mapped[int] = fk("users.id")
    dismissed_at: Mapped[datetime] = created_at_column()
    cleared_at: Mapped[datetime | None]  # set when stock rises above the reorder level


# ---------------------------------------------------------------------------
# Triggers and view, created together with the tables
# (inside DDL(), a literal % is written %%)
# ---------------------------------------------------------------------------

# Trigger function that always raises an error.
event.listen(
    Base.metadata,
    "before_create",
    DDL(
        """
        CREATE OR REPLACE FUNCTION forbid_change() RETURNS trigger AS $$
        BEGIN
            RAISE EXCEPTION '%% is append-only', TG_TABLE_NAME;
        END
        $$ LANGUAGE plpgsql
        """
    ),
)
event.listen(Base.metadata, "after_drop", DDL("DROP FUNCTION IF EXISTS forbid_change()"))


def _make_append_only(model: type[Base]) -> None:
    """Block UPDATE, DELETE and TRUNCATE on a table."""
    table = model.__table__
    event.listen(
        table,
        "after_create",
        DDL(
            f"CREATE TRIGGER {table.name}_append_only "
            f"BEFORE UPDATE OR DELETE ON {table.name} "
            f"FOR EACH ROW EXECUTE FUNCTION forbid_change()"
        ),
    )
    event.listen(
        table,
        "after_create",
        DDL(
            f"CREATE TRIGGER {table.name}_no_truncate "
            f"BEFORE TRUNCATE ON {table.name} "
            f"FOR EACH STATEMENT EXECUTE FUNCTION forbid_change()"
        ),
    )


_make_append_only(StockMovement)
_make_append_only(ItemEvent)


# stock_deltas: one signed change per movement per location it touched.
# First half: every movement at location_id (a transfer is minus at the source).
# Second half: transfers again, plus at to_location_id.
event.listen(
    StockMovement.__table__,
    "after_create",
    DDL(
        """
        CREATE VIEW stock_deltas AS
        SELECT item_id,
               location_id,
               CASE kind
                   WHEN 'receipt'    THEN  quantity
                   WHEN 'issue'      THEN -quantity
                   WHEN 'transfer'   THEN -quantity
                   WHEN 'adjustment' THEN  quantity
               END AS delta
        FROM stock_movements
        UNION ALL
        SELECT item_id,
               to_location_id AS location_id,
               quantity       AS delta
        FROM stock_movements
        WHERE kind = 'transfer'
        """
    ),
)
# Drops the view before its table.
event.listen(StockMovement.__table__, "before_drop", DDL("DROP VIEW IF EXISTS stock_deltas"))
