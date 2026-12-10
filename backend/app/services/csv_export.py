"""The current stock position as a CSV file."""

import csv
import io

from sqlalchemy import and_, func, select, true
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import Category, Item, Location
from app.services import stock

HEADER = ["sku", "name", "category", "unit", "location_code", "location_name", "on_hand", "status"]


def _safe(text: str) -> str:
    """Excel runs a cell starting with one of these as a formula, so an item named "=..." could
    run something on the reader's computer. A leading apostrophe makes it plain text."""
    return f"'{text}" if text.startswith(("=", "+", "-", "@", "\t", "\r")) else text


async def export_stock(session: AsyncSession) -> tuple[str, bytes]:
    """(file name, content): one row per item per location, zeros and archived items included."""
    per_place = stock.totals_by_item_and_location()
    rows = await session.execute(
        select(
            Item.sku,
            Item.name,
            Category.name,
            Item.unit,
            Location.code,
            Location.name,
            func.coalesce(per_place.c.on_hand, 0),
            Item.archived_at,
        )
        .join(Category, Category.id == Item.category_id)
        .join(Location, true())  # every item with every location
        .outerjoin(
            per_place, and_(per_place.c.item_id == Item.id, per_place.c.location_id == Location.id)
        )
        .order_by(Item.sku, Location.code)
    )

    out = io.StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(HEADER)
    for *texts, on_hand, archived_at in rows:
        writer.writerow([*map(_safe, texts), on_hand, "archived" if archived_at else "active"])

    today = await session.scalar(select(func.timezone(settings.app_timezone, func.now())))
    # utf-8-sig starts the file with the mark that makes Excel read it as UTF-8
    return f"stock-{today:%Y-%m-%d}.csv", out.getvalue().encode("utf-8-sig")
