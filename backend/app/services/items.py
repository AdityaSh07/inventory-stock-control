"""Items: list and search, create, edit, archive and restore. Every change writes its timeline
rows (item_events) in the same transaction, so the history can never miss a change."""

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.errors import AppError, ConflictError, NotFoundError
from app.models import Category, Item, ItemEvent, Location
from app.schemas import ItemCreate, ItemListOut, ItemListQuery, ItemListRow, ItemUpdate
from app.services import alerts, stock
from app.services.stock import stock_deltas


async def _category_name(session: AsyncSession, category_id: int) -> str:
    category = await session.get(Category, category_id)
    if category is None:
        raise AppError("Category does not exist")
    return category.name


async def _get_item_for_update(session: AsyncSession, item_id: int) -> Item:
    """Load the item and lock its row until commit, so changes to one item run one at a time."""
    item = await session.get(Item, item_id, with_for_update=True, populate_existing=True)
    if item is None:
        raise NotFoundError("Item not found")
    return item


async def _commit_and_reload(session: AsyncSession, item: Item) -> Item:
    """Commit, then reload values the database set (updated_at, archived_at)."""
    await session.commit()
    await session.refresh(item)
    return item


def _escape_like(text: str) -> str:
    """Make % and _ match themselves: in LIKE they are wildcards."""
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


async def list_items(session: AsyncSession, params: ItemListQuery) -> ItemListOut:
    """Search, filter, sort and page items in one SQL query, with on-hand stock summed from the
    ledger. The total is counted over the same filtered query before paging."""
    if params.category_id is not None:
        await _category_name(session, params.category_id)
    if params.location_id is not None and await session.get(Location, params.location_id) is None:
        raise AppError("Location does not exist")

    # On hand per item across every location. LEFT JOIN + coalesce: an item that has never
    # moved has no rows in the ledger and must show 0, not disappear.
    totals = stock.totals_by_item()
    on_hand = func.coalesce(totals.c.on_hand, 0)
    # One definition of "low stock", used for both the flag and the filter (same rule as alerts).
    at_or_below = on_hand <= Item.reorder_level

    query = (
        select(
            Item.id,
            Item.sku,
            Item.name,
            Item.unit,
            Item.reorder_level,
            Item.category_id,
            Category.name.label("category_name"),
            Item.archived_at,
            on_hand.label("on_hand"),
            at_or_below.label("at_or_below_reorder"),
        )
        .join(Category, Category.id == Item.category_id)
        .outerjoin(totals, totals.c.item_id == Item.id)
    )
    sort_on_hand = on_hand

    if params.location_id is not None:
        # "What is at this location": an inner join keeps only items with stock there.
        here = (
            select(stock_deltas.c.item_id, func.sum(stock_deltas.c.delta).label("on_hand"))
            .where(stock_deltas.c.location_id == params.location_id)
            .group_by(stock_deltas.c.item_id)
            .subquery()
        )
        query = (
            query.add_columns(here.c.on_hand.label("location_on_hand"))
            .join(here, here.c.item_id == Item.id)
            .where(here.c.on_hand > 0)
        )
        sort_on_hand = here.c.on_hand

    if params.archived == "active":
        query = query.where(Item.archived_at.is_(None))
    elif params.archived == "archived":
        query = query.where(Item.archived_at.is_not(None))
    if params.q is not None:
        pattern = f"%{_escape_like(params.q)}%"
        query = query.where(or_(Item.name.ilike(pattern, escape="\\"), Item.sku.ilike(pattern, escape="\\")))
    if params.category_id is not None:
        query = query.where(Item.category_id == params.category_id)
    if params.low_stock:
        query = query.where(at_or_below)

    total = await session.scalar(select(func.count()).select_from(query.subquery()))

    sort_column = {
        "name": func.lower(Item.name),
        "on_hand": sort_on_hand,
        "reorder_level": Item.reorder_level,
    }[params.sort]
    # id breaks ties, so rows with equal values keep the same order from page to page.
    if params.order == "desc":
        query = query.order_by(sort_column.desc(), Item.id.desc())
    else:
        query = query.order_by(sort_column.asc(), Item.id.asc())

    rows = await session.execute(
        query.limit(params.page_size).offset((params.page - 1) * params.page_size)
    )
    return ItemListOut(
        items=[ItemListRow(**row._mapping) for row in rows],
        total=total,
        page=params.page,
        page_size=params.page_size,
    )


async def get_item(session: AsyncSession, item_id: int) -> Item:
    item = await session.get(Item, item_id)
    if item is None:
        raise NotFoundError("Item not found")
    return item


async def create_item(session: AsyncSession, data: ItemCreate, actor_id: int) -> Item:
    await _category_name(session, data.category_id)
    if await session.scalar(select(Item.id).where(func.upper(Item.sku) == data.sku)):
        raise ConflictError(f"SKU '{data.sku}' already exists")

    item = Item(**data.model_dump(), created_by=actor_id)
    session.add(item)
    try:
        await session.flush()  # gets item.id; a duplicate SKU created at the same moment fails here
    except IntegrityError:
        await session.rollback()
        raise ConflictError(f"SKU '{data.sku}' already exists")
    session.add(ItemEvent(item_id=item.id, kind="created", actor_id=actor_id))
    return await _commit_and_reload(session, item)


async def update_item(session: AsyncSession, item_id: int, data: ItemUpdate, actor_id: int) -> Item:
    """Apply the fields that were sent; one field_changed row per value that actually changed."""
    item = await _get_item_for_update(session, item_id)
    changes = data.model_dump(exclude_unset=True)

    for field, new_value in changes.items():
        old_value = getattr(item, field)
        if new_value == old_value:
            continue
        if field == "category_id":
            # Store names, not ids, so renaming a category later does not rewrite history.
            event_field = "category"
            old_text = await _category_name(session, old_value)
            new_text = await _category_name(session, new_value)
        else:
            event_field, old_text, new_text = field, str(old_value), str(new_value)
        setattr(item, field, new_value)
        session.add(
            ItemEvent(
                item_id=item.id,
                kind="field_changed",
                field=event_field,
                old_value=old_text,
                new_value=new_text,
                actor_id=actor_id,
            )
        )
        if field == "reorder_level":
            # Lowering the level below the stock ends the low period, like a receipt would.
            await alerts.clear_dismissal_if_recovered(session, item)
    return await _commit_and_reload(session, item)


async def archive_item(session: AsyncSession, item_id: int, actor_id: int) -> Item:
    item = await _get_item_for_update(session, item_id)
    if item.archived_at is not None:
        raise ConflictError("Item is already archived")
    item.archived_at = func.now()
    session.add(ItemEvent(item_id=item.id, kind="archived", actor_id=actor_id))
    return await _commit_and_reload(session, item)


async def restore_item(session: AsyncSession, item_id: int, actor_id: int) -> Item:
    item = await _get_item_for_update(session, item_id)
    if item.archived_at is None:
        raise ConflictError("Item is not archived")
    item.archived_at = None
    session.add(ItemEvent(item_id=item.id, kind="restored", actor_id=actor_id))
    return await _commit_and_reload(session, item)
