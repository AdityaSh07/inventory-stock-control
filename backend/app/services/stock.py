"""On-hand stock, always calculated from the ledger through the stock_deltas view."""

from sqlalchemy import column, func, select, table
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Location

# The view as a lightweight table: usable in queries, but not part of the models' metadata,
# so create_all never tries to create it as a real table.
stock_deltas = table("stock_deltas", column("item_id"), column("location_id"), column("delta"))


def totals_by_item():
    """Subquery (item_id, on_hand): each item's stock summed across every location.
    Items with no movements have no row; LEFT JOIN it and coalesce to 0."""
    return (
        select(stock_deltas.c.item_id, func.sum(stock_deltas.c.delta).label("on_hand"))
        .group_by(stock_deltas.c.item_id)
        .subquery()
    )


def totals_by_item_and_location():
    """Subquery (item_id, location_id, on_hand): each item's stock at each location it has
    touched. Locations an item never touched have no row."""
    return (
        select(
            stock_deltas.c.item_id,
            stock_deltas.c.location_id,
            func.sum(stock_deltas.c.delta).label("on_hand"),
        )
        .group_by(stock_deltas.c.item_id, stock_deltas.c.location_id)
        .subquery()
    )


async def total_on_hand(session: AsyncSession, item_id: int) -> int:
    """One item's stock summed across every location."""
    return await session.scalar(
        select(func.coalesce(func.sum(stock_deltas.c.delta), 0)).where(stock_deltas.c.item_id == item_id)
    )


async def on_hand_at(session: AsyncSession, item_id: int, location_id: int) -> int:
    return await session.scalar(
        select(func.coalesce(func.sum(stock_deltas.c.delta), 0)).where(
            stock_deltas.c.item_id == item_id, stock_deltas.c.location_id == location_id
        )
    )


async def on_hand_by_location(session: AsyncSession, item_id: int) -> list[tuple[int, str, str, int]]:
    """(location id, name, code, on hand) for every location, 0 where the item has no movements.

    The item filter sits inside the subquery: filtering after the LEFT JOIN would drop the
    locations with no rows, which are exactly the ones that should show 0.
    """
    per_location = (
        select(stock_deltas.c.location_id, func.sum(stock_deltas.c.delta).label("on_hand"))
        .where(stock_deltas.c.item_id == item_id)
        .group_by(stock_deltas.c.location_id)
        .subquery()
    )
    rows = await session.execute(
        select(Location.id, Location.name, Location.code, func.coalesce(per_location.c.on_hand, 0))
        .outerjoin(per_location, per_location.c.location_id == Location.id)
        .order_by(Location.name)
    )
    return [tuple(row) for row in rows]
