"""Items: create, edit, archive and restore. Every change writes its timeline rows
(item_events) in the same transaction, so the history can never miss a change."""

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.errors import AppError, ConflictError, NotFoundError
from app.models import Category, Item, ItemEvent
from app.schemas import ItemCreate, ItemUpdate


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
