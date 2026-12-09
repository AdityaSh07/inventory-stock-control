"""Item timeline: reading it, and adding notes. The rows themselves are append-only
(database triggers), and item changes write their rows in services/items.py."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.errors import NotFoundError
from app.models import Item, ItemEvent, User
from app.schemas import TimelineEntryOut


def _entry(event: ItemEvent, actor_name: str) -> TimelineEntryOut:
    return TimelineEntryOut(
        id=event.id,
        kind=event.kind,
        field=event.field,
        old_value=event.old_value,
        new_value=event.new_value,
        body=event.body,
        actor_id=event.actor_id,
        actor_name=actor_name,
        created_at=event.created_at,
    )


async def _ensure_item_exists(session: AsyncSession, item_id: int) -> None:
    if await session.get(Item, item_id) is None:
        raise NotFoundError("Item not found")


async def get_timeline(session: AsyncSession, item_id: int) -> list[TimelineEntryOut]:
    """Oldest first. Ordered by id, because rows written in one transaction share the same time."""
    await _ensure_item_exists(session, item_id)
    rows = await session.execute(
        select(ItemEvent, User.full_name)
        .join(User, User.id == ItemEvent.actor_id)
        .where(ItemEvent.item_id == item_id)
        .order_by(ItemEvent.id)
    )
    return [_entry(event, actor_name) for event, actor_name in rows]


async def add_note(session: AsyncSession, item_id: int, body: str, actor: User) -> TimelineEntryOut:
    await _ensure_item_exists(session, item_id)
    event = ItemEvent(item_id=item_id, kind="note", body=body, actor_id=actor.id)
    session.add(event)
    await session.commit()
    return _entry(event, actor.full_name)
