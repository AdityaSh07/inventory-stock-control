"""Low-stock alerts.

An item is in alert when its on-hand quantity summed across every location is at or below its
reorder level, it is not archived, and it has no active dismissal (cleared_at IS NULL).
"""

from sqlalchemy import and_, exists, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.errors import NotFoundError
from app.models import Category, Item, LowStockDismissal, User
from app.schemas import AlertOut
from app.services import stock


def _active_dismissal(item_id):
    return and_(LowStockDismissal.item_id == item_id, LowStockDismissal.cleared_at.is_(None))


def _alert_rule(totals):
    """(on_hand, condition) for "this item is in alert", given the per-item totals subquery.
    The list and the badge count both use this, so they can never disagree."""
    on_hand = func.coalesce(totals.c.on_hand, 0)
    condition = and_(
        Item.archived_at.is_(None),
        on_hand <= Item.reorder_level,
        ~exists().where(_active_dismissal(Item.id)),
    )
    return on_hand, condition


async def list_alerts(session: AsyncSession) -> list[AlertOut]:
    totals = stock.totals_by_item()
    on_hand, in_alert = _alert_rule(totals)
    rows = await session.execute(
        select(
            Item.id.label("item_id"),
            Item.sku,
            Item.name,
            Item.unit,
            Item.category_id,
            Category.name.label("category_name"),
            on_hand.label("on_hand"),
            Item.reorder_level,
        )
        .join(Category, Category.id == Item.category_id)
        .outerjoin(totals, totals.c.item_id == Item.id)
        .where(in_alert)
        .order_by(func.lower(Item.name), Item.id)
    )
    return [AlertOut(**row._mapping) for row in rows]


async def count_alerts(session: AsyncSession) -> int:
    totals = stock.totals_by_item()
    _, in_alert = _alert_rule(totals)
    return await session.scalar(
        select(func.count())
        .select_from(Item)
        .outerjoin(totals, totals.c.item_id == Item.id)
        .where(in_alert)
    )


async def dismiss(session: AsyncSession, item_id: int, manager: User) -> None:
    """Save a dismissal only if the item is really in alert right now; otherwise do nothing.

    The item row is locked first (the same lock movements take), so a receipt cannot land
    between checking the stock and saving the dismissal. Saving one while the item is not low
    would hide its next alert instead of the current one.
    """
    item = await session.get(Item, item_id, with_for_update=True, populate_existing=True)
    if item is None:
        raise NotFoundError("Item not found")

    already_dismissed = await session.scalar(select(exists().where(_active_dismissal(item_id))))
    if (
        item.archived_at is None
        and not already_dismissed
        and await stock.total_on_hand(session, item_id) <= item.reorder_level
    ):
        session.add(LowStockDismissal(item_id=item_id, dismissed_by=manager.id))
    await session.commit()


async def clear_dismissal_if_recovered(session: AsyncSession, item: Item) -> None:
    """Re-arm the alert: if the item's total is now above its reorder level, clear its active
    dismissal, so the next time it falls to the level the alert shows again.

    Called after a movement and after a reorder level edit, inside the caller's transaction and
    under its item lock, before the caller commits.
    """
    await session.flush()  # the new movement or level must be visible to the check below
    if await stock.total_on_hand(session, item.id) > item.reorder_level:
        await session.execute(
            update(LowStockDismissal).where(_active_dismissal(item.id)).values(cleared_at=func.now())
        )
