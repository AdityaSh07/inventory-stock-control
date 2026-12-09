"""Dashboard: headline numbers, stock by category and by location, and weekly receipt and issue
counts. All counting and summing runs in SQL.

"Today" and "this week" (weeks start on Monday) are worked out by Postgres in
settings.app_timezone (IST by default), so they follow the team's clock, not the server's UTC.
"""

from datetime import datetime, timedelta

from sqlalchemy import DateTime, cast, distinct, func, literal, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import Category, Item, Location, StockMovement
from app.schemas import (
    CategoryStockOut,
    DashboardHeadlineOut,
    DashboardOut,
    LocationStockSummaryOut,
    UnitQuantityOut,
    WeekVolumeOut,
)
from app.services import stock

WEEKS = 8  # this week and the 7 before it


async def _time_bounds(session: AsyncSession, now: datetime | None):
    """Start of today, of this week, and of the 8-week chart, as moments in time, plus the
    local date of this week's Monday. `now` is only passed by tests, to pin the clock."""
    tz = settings.app_timezone
    now_expr = func.now() if now is None else cast(literal(now), DateTime(timezone=True))
    local_now = func.timezone(tz, now_expr)  # wall-clock time in the app time zone
    local_monday = func.date_trunc("week", local_now)  # Postgres weeks start on Monday
    return (
        await session.execute(
            select(
                func.timezone(tz, func.date_trunc("day", local_now)).label("today_start"),
                func.timezone(tz, local_monday).label("week_start"),
                func.timezone(tz, local_monday - timedelta(weeks=WEEKS - 1)).label("chart_start"),
                local_monday.label("local_monday"),
            )
        )
    ).one()


async def _headline(session: AsyncSession, bounds) -> DashboardHeadlineOut:
    totals = stock.totals_by_item()
    on_hand = func.coalesce(totals.c.on_hand, 0)
    active_items, at_or_below = (
        await session.execute(
            select(func.count(), func.count().filter(on_hand <= Item.reorder_level))
            .select_from(Item)
            .outerjoin(totals, totals.c.item_id == Item.id)
            .where(Item.archived_at.is_(None))
        )
    ).one()

    # Today always falls inside this week, so one pass over this week's movements gives both.
    movements_today, items_moved_this_week = (
        await session.execute(
            select(
                func.count().filter(StockMovement.created_at >= bounds.today_start),
                func.count(distinct(StockMovement.item_id)),
            ).where(StockMovement.created_at >= bounds.week_start)
        )
    ).one()

    return DashboardHeadlineOut(
        active_items=active_items,
        at_or_below_reorder=at_or_below,
        movements_today=movements_today,
        items_moved_this_week=items_moved_this_week,
    )


async def _by_category(session: AsyncSession) -> list[CategoryStockOut]:
    """Every category (0 where it has no stock), with active items' totals split by unit."""
    totals = stock.totals_by_item()
    unit = func.lower(Item.unit)
    rows = await session.execute(
        select(Item.category_id, unit, func.count(), func.sum(totals.c.on_hand))
        .join(totals, totals.c.item_id == Item.id)
        .where(Item.archived_at.is_(None), totals.c.on_hand > 0)
        .group_by(Item.category_id, unit)
        .order_by(unit)
    )
    categories = await session.execute(select(Category.id, Category.name).order_by(func.lower(Category.name), Category.id))
    out = {cid: CategoryStockOut(category_id=cid, name=name, items_in_stock=0, quantities=[]) for cid, name in categories}
    for category_id, unit_name, items, on_hand in rows:
        out[category_id].items_in_stock += items  # each item has one unit, so the counts add up
        out[category_id].quantities.append(UnitQuantityOut(unit=unit_name, on_hand=on_hand))
    return list(out.values())


async def _by_location(session: AsyncSession) -> list[LocationStockSummaryOut]:
    """Every location (0 where it has no stock), with active items' stock there split by unit."""
    per_place = stock.totals_by_item_and_location()
    unit = func.lower(Item.unit)
    rows = await session.execute(
        select(per_place.c.location_id, unit, func.count(), func.sum(per_place.c.on_hand))
        .select_from(per_place)
        .join(Item, Item.id == per_place.c.item_id)
        .where(Item.archived_at.is_(None), per_place.c.on_hand > 0)
        .group_by(per_place.c.location_id, unit)
        .order_by(unit)
    )
    locations = await session.execute(select(Location.id, Location.name, Location.code).order_by(Location.name, Location.id))
    out = {
        lid: LocationStockSummaryOut(location_id=lid, name=name, code=code, items_in_stock=0, quantities=[])
        for lid, name, code in locations
    }
    for location_id, unit_name, items, on_hand in rows:
        out[location_id].items_in_stock += items
        out[location_id].quantities.append(UnitQuantityOut(unit=unit_name, on_hand=on_hand))
    return list(out.values())


async def _weekly(session: AsyncSession, bounds) -> list[WeekVolumeOut]:
    """Number of receipts and issues per week, 8 weeks, oldest first; 0 for a quiet week."""
    week = func.date_trunc("week", func.timezone(settings.app_timezone, StockMovement.created_at))
    rows = await session.execute(
        select(
            week,
            func.count().filter(StockMovement.kind == "receipt"),
            func.count().filter(StockMovement.kind == "issue"),
        )
        .where(StockMovement.created_at >= bounds.chart_start, StockMovement.kind.in_(["receipt", "issue"]))
        .group_by(week)
    )
    counts = {local_monday.date(): (receipts, issues) for local_monday, receipts, issues in rows}
    first = bounds.local_monday.date() - timedelta(weeks=WEEKS - 1)
    weeks = [first + timedelta(weeks=n) for n in range(WEEKS)]
    return [
        WeekVolumeOut(week_start=w, receipts=counts.get(w, (0, 0))[0], issues=counts.get(w, (0, 0))[1])
        for w in weeks
    ]


async def get_dashboard(session: AsyncSession, now: datetime | None = None) -> DashboardOut:
    bounds = await _time_bounds(session, now)
    return DashboardOut(
        timezone=settings.app_timezone,
        headline=await _headline(session, bounds),
        by_category=await _by_category(session),
        by_location=await _by_location(session),
        weekly=await _weekly(session, bounds),
    )
