"""Item endpoints. Anyone logged in can read and add notes; only managers can change items.

GET   /items                 search, filter, sort and page items, with on-hand stock
POST  /items                 create (manager)
GET   /items/{id}            one item, archived or not
PATCH /items/{id}            edit name, description, unit, reorder level, category (manager)
POST  /items/{id}/archive    archive (manager)
POST  /items/{id}/restore    restore (manager)
GET   /items/{id}/timeline   created, field changes, notes, archive/restore, oldest first
POST  /items/{id}/notes      add a note to the timeline (staff or manager)
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import get_current_user, get_session, require_manager
from app.models import Item, User
from app.schemas import (
    ItemCreate,
    ItemListOut,
    ItemListQuery,
    ItemOut,
    ItemUpdate,
    NoteIn,
    TimelineEntryOut,
)
from app.services import items as item_service
from app.services import timeline as timeline_service

router = APIRouter(prefix="/items", tags=["items"])


@router.get("", response_model=ItemListOut, dependencies=[Depends(get_current_user)])
async def list_items(
    params: Annotated[ItemListQuery, Query()],
    session: AsyncSession = Depends(get_session),
) -> ItemListOut:
    return await item_service.list_items(session, params)


@router.post("", response_model=ItemOut, status_code=status.HTTP_201_CREATED)
async def create_item(
    body: ItemCreate,
    manager: User = Depends(require_manager),
    session: AsyncSession = Depends(get_session),
) -> Item:
    return await item_service.create_item(session, body, manager.id)


@router.get("/{item_id}", response_model=ItemOut, dependencies=[Depends(get_current_user)])
async def get_item(item_id: int, session: AsyncSession = Depends(get_session)) -> Item:
    return await item_service.get_item(session, item_id)


@router.patch("/{item_id}", response_model=ItemOut)
async def update_item(
    item_id: int,
    body: ItemUpdate,
    manager: User = Depends(require_manager),
    session: AsyncSession = Depends(get_session),
) -> Item:
    return await item_service.update_item(session, item_id, body, manager.id)


@router.post("/{item_id}/archive", response_model=ItemOut)
async def archive_item(
    item_id: int,
    manager: User = Depends(require_manager),
    session: AsyncSession = Depends(get_session),
) -> Item:
    return await item_service.archive_item(session, item_id, manager.id)


@router.post("/{item_id}/restore", response_model=ItemOut)
async def restore_item(
    item_id: int,
    manager: User = Depends(require_manager),
    session: AsyncSession = Depends(get_session),
) -> Item:
    return await item_service.restore_item(session, item_id, manager.id)


@router.get(
    "/{item_id}/timeline",
    response_model=list[TimelineEntryOut],
    dependencies=[Depends(get_current_user)],
)
async def get_timeline(item_id: int, session: AsyncSession = Depends(get_session)) -> list[TimelineEntryOut]:
    return await timeline_service.get_timeline(session, item_id)


@router.post("/{item_id}/notes", response_model=TimelineEntryOut, status_code=status.HTTP_201_CREATED)
async def add_note(
    item_id: int,
    body: NoteIn,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> TimelineEntryOut:
    return await timeline_service.add_note(session, item_id, body.body, user)
