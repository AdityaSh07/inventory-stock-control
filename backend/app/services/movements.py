"""Recording stock movements and reading an item's movement history and stock.

Recording runs in one transaction under the item's row lock, so two movements on the same item
run one after the other: each one sees the stock left by the previous one, and stock can never
be driven below zero by two requests at the same moment. In the same transaction, a movement
that lifts the item above its reorder level clears its alert dismissal (re-arms the alert).
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.errors import AppError, ConflictError, ForbiddenError, NotFoundError
from app.models import Item, Location, StockMovement, User
from app.schemas import ItemStockOut, LocationStockOut, MovementIn, MovementOut
from app.services import alerts, stock
from app.services.access import can_act_at


def _out(movement: StockMovement, recorded_by: str) -> MovementOut:
    return MovementOut(
        id=movement.id,
        item_id=movement.item_id,
        kind=movement.kind,
        quantity=movement.quantity,
        location_id=movement.location_id,
        to_location_id=movement.to_location_id,
        reason=movement.reason,
        note=movement.note,
        created_by=movement.created_by,
        created_by_name=recorded_by,
        created_at=movement.created_at,
    )


async def _ensure_item_exists(session: AsyncSession, item_id: int) -> None:
    if await session.get(Item, item_id) is None:
        raise NotFoundError("Item not found")


async def _location_codes(session: AsyncSession, location_ids: list[int]) -> dict[int, str]:
    """Codes of the given locations, for messages; 400 if any does not exist."""
    rows = await session.execute(select(Location.id, Location.code).where(Location.id.in_(location_ids)))
    codes = dict(rows.all())
    if len(codes) != len(set(location_ids)):
        raise AppError("Location does not exist")
    return codes


def _losing_location(data: MovementIn) -> int | None:
    """The location whose stock goes down, if any. Receipts and transfer destinations only go up."""
    if data.kind in ("issue", "transfer") or (data.kind == "adjustment" and data.quantity < 0):
        return data.location_id
    return None


async def record_movement(session: AsyncSession, item_id: int, data: MovementIn, user: User) -> MovementOut:
    # Lock the item row until commit: same lock as item edit / archive / restore.
    item = await session.get(Item, item_id, with_for_update=True, populate_existing=True)
    if item is None:
        raise NotFoundError("Item not found")

    location_ids = [data.location_id] + ([data.to_location_id] if data.kind == "transfer" else [])
    codes = await _location_codes(session, location_ids)

    if data.kind == "adjustment" and user.role != "manager":
        raise ForbiddenError("Only managers can record adjustments")
    for location_id in location_ids:  # a transfer needs both the source and the destination
        if not await can_act_at(session, user, location_id):
            raise ForbiddenError(f"You are not assigned to location {codes[location_id]}")

    if item.archived_at is not None:
        raise ConflictError("Item is archived; restore it before recording movements")

    losing = _losing_location(data)
    if losing is not None:
        on_hand = await stock.on_hand_at(session, item_id, losing)
        if on_hand < abs(data.quantity):
            raise ConflictError(f"Not enough stock: only {on_hand} left at {codes[losing]}")

    movement = StockMovement(item_id=item_id, **data.model_dump(), created_by=user.id)
    session.add(movement)
    await alerts.clear_dismissal_if_recovered(session, item)
    await session.commit()
    return _out(movement, user.full_name)


async def list_movements(session: AsyncSession, item_id: int) -> list[MovementOut]:
    """The item's full movement history, oldest first."""
    await _ensure_item_exists(session, item_id)
    rows = await session.execute(
        select(StockMovement, User.full_name)
        .join(User, User.id == StockMovement.created_by)
        .where(StockMovement.item_id == item_id)
        .order_by(StockMovement.id)
    )
    return [_out(movement, name) for movement, name in rows]


async def item_stock(session: AsyncSession, item_id: int) -> ItemStockOut:
    """On hand at every location (0 where none) and the total across all of them."""
    await _ensure_item_exists(session, item_id)
    locations = [
        LocationStockOut(location_id=lid, name=name, code=code, on_hand=on_hand)
        for lid, name, code, on_hand in await stock.on_hand_by_location(session, item_id)
    ]
    return ItemStockOut(item_id=item_id, total=sum(l.on_hand for l in locations), locations=locations)
