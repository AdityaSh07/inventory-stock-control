"""On-hand stock, always calculated from the ledger through the stock_deltas view."""

from sqlalchemy import column, func, select, table
from sqlalchemy.ext.asyncio import AsyncSession

# The view as a lightweight table: usable in queries, but not part of the models' metadata,
# so create_all never tries to create it as a real table.
stock_deltas = table("stock_deltas", column("item_id"), column("location_id"), column("delta"))


async def on_hand_at(session: AsyncSession, item_id: int, location_id: int) -> int:
    return await session.scalar(
        select(func.coalesce(func.sum(stock_deltas.c.delta), 0)).where(
            stock_deltas.c.item_id == item_id, stock_deltas.c.location_id == location_id
        )
    )
