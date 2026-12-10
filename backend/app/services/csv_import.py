"""Bulk import of items and receipts from CSV.

Every row is checked with the same rules as the normal endpoints (ItemCreate, MovementIn). The
good rows are then saved together in one transaction, and each bad row goes into the report. If
anything unexpected fails, nothing is saved.
"""

from pydantic import ValidationError
from sqlalchemy import func, insert, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Category, Item, ItemEvent, Location, LowStockDismissal, StockMovement, User
from app.schemas import ImportReportOut, ImportRowError, ItemCreate, MovementIn, normalise_code
from app.services import alerts
from app.services.assignments import locations_of_user
from app.services.csv_reader import CsvRow, read_rows

ITEM_COLUMNS = ["sku", "name", "unit", "reorder_level", "category"]
ITEM_OPTIONAL = ["description"]
RECEIPT_COLUMNS = ["sku", "location", "quantity"]
RECEIPT_OPTIONAL = ["note"]


def _first_problems(row: CsvRow, required: list[str]) -> list[str]:
    """A malformed row or empty required values; checked before anything else."""
    if row.problem:
        return [row.problem]
    return [f"{column} is empty" for column in required if not row.values[column]]


def _explain(error: ValidationError) -> list[str]:
    """Pydantic's errors as short messages for the report."""
    messages = []
    for e in error.errors():
        if e["type"].startswith("int_parsing"):
            text = "must be a whole number"
        elif e["type"] == "string_pattern_mismatch":
            text = "only letters, digits, dots, dashes and underscores are allowed"
        else:
            text = e["msg"].removeprefix("Value error, ")
        messages.append(f"{e['loc'][0]}: {text}" if e["loc"] else text)
    return messages


def _report(rows: list[CsvRow], problems: dict[int, list[str]]) -> ImportReportOut:
    """problems: row number -> what is wrong with it."""
    errors = [
        ImportRowError(row=row.number, sku=row.values["sku"], error="; ".join(problems[row.number]))
        for row in rows
        if row.number in problems
    ]
    return ImportReportOut(
        total_rows=len(rows), imported=len(rows) - len(errors), failed=len(errors), errors=errors
    )


# ---------------------------------------------------------------------------
# Items
# ---------------------------------------------------------------------------

async def import_items(session: AsyncSession, data: bytes, actor_id: int) -> ImportReportOut:
    rows = read_rows(data, ITEM_COLUMNS, ITEM_OPTIONAL)
    categories = await session.execute(select(func.lower(Category.name), Category.id))
    category_ids = dict(categories.all())

    problems: dict[int, list[str]] = {}
    good: dict[str, tuple[CsvRow, ItemCreate]] = {}  # by SKU
    for row in rows:
        found = _first_problems(row, ITEM_COLUMNS)
        if not found:
            values = dict(row.values)
            category = values.pop("category")
            category_id = category_ids.get(category.lower())
            if category_id is None:
                found.append(f"Category '{category}' does not exist")
            try:
                item = ItemCreate(**values, category_id=category_id or 0)
            except ValidationError as e:
                found += _explain(e)
            else:
                if item.sku in good:
                    found.append(f"SKU '{item.sku}' already appears in row {good[item.sku][0].number}")
        if found:
            problems[row.number] = found
        else:
            good[item.sku] = (row, item)

    created: dict[str, int] = {}  # SKU -> id
    if good:
        # A SKU that already exists is skipped by the database and missing from the result, even
        # if someone else creates it at this very moment. Inserting in SKU order means two imports
        # at once wait for each other instead of deadlocking.
        result = await session.execute(
            pg_insert(Item.__table__).on_conflict_do_nothing().returning(Item.__table__.c.sku, Item.__table__.c.id),
            [{**good[sku][1].model_dump(), "created_by": actor_id} for sku in sorted(good)],
        )
        created = dict(result.all())
    if created:
        await session.execute(
            insert(ItemEvent),
            [{"item_id": item_id, "kind": "created", "actor_id": actor_id} for item_id in created.values()],
        )
    await session.commit()

    for sku, (row, _) in good.items():
        if sku not in created:
            problems[row.number] = [f"SKU '{sku}' already exists"]
    return _report(rows, problems)


# ---------------------------------------------------------------------------
# Receipts
# ---------------------------------------------------------------------------

async def _lock_items(session: AsyncSession, rows: list[CsvRow]) -> dict[str, Item]:
    """The items named in the file, by SKU, locked until commit (the same lock a single movement
    takes). Always in id order, so two imports at once wait for each other instead of deadlocking."""
    skus = {normalise_code(row.values["sku"]) for row in rows}
    items = await session.scalars(
        select(Item).where(func.upper(Item.sku).in_(skus)).order_by(Item.id).with_for_update()
    )
    return {item.sku.upper(): item for item in items}


async def import_receipts(session: AsyncSession, data: bytes, user: User) -> ImportReportOut:
    rows = read_rows(data, RECEIPT_COLUMNS, RECEIPT_OPTIONAL)
    location_ids = dict((await session.execute(select(Location.code, Location.id))).all())
    allowed = {location.id for location in await locations_of_user(session, user.id)}
    items = await _lock_items(session, rows)

    problems: dict[int, list[str]] = {}
    receipts: list[dict] = []
    for row in rows:
        found = _first_problems(row, RECEIPT_COLUMNS)
        if not found:
            sku, code = normalise_code(row.values["sku"]), normalise_code(row.values["location"])
            item, location_id = items.get(sku), location_ids.get(code)
            if item is None:
                found.append(f"Item '{sku}' does not exist")
            elif item.archived_at is not None:
                found.append("Item is archived; restore it before recording movements")
            if location_id is None:
                found.append(f"Location '{code}' does not exist")
            elif location_id not in allowed:
                found.append(f"You are not assigned to location {code}")
            try:
                receipt = MovementIn(
                    kind="receipt",
                    quantity=row.values["quantity"],
                    location_id=location_id or 0,
                    note=row.values.get("note"),
                )
            except ValidationError as e:
                found += _explain(e)
        if found:
            problems[row.number] = found
        else:
            receipts.append({**receipt.model_dump(), "item_id": item.id, "created_by": user.id})

    if receipts:
        await session.execute(insert(StockMovement), receipts)
        await _rearm_alerts(session, {r["item_id"] for r in receipts}, items)
    await session.commit()
    return _report(rows, problems)


async def _rearm_alerts(session: AsyncSession, received: set[int], items: dict[str, Item]) -> None:
    """Same as after a single receipt, but only for received items that have a dismissed alert."""
    dismissed = set(
        await session.scalars(
            select(LowStockDismissal.item_id).where(
                LowStockDismissal.cleared_at.is_(None), LowStockDismissal.item_id.in_(received)
            )
        )
    )
    for item in items.values():
        if item.id in dismissed:
            await alerts.clear_dismissal_if_recovered(session, item)
