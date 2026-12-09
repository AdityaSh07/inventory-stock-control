"""Stock movement endpoints.

POST /items/{id}/movements   record a receipt, issue, transfer or adjustment
                             (staff: no adjustments, only at assigned locations; managers: anything)
GET  /items/{id}/movements   the item's movement history, oldest first
GET  /items/{id}/stock       on hand per location and in total
"""

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import get_current_user, get_session
from app.models import User
from app.schemas import ItemStockOut, MovementIn, MovementOut
from app.services import movements as movement_service

router = APIRouter(prefix="/items", tags=["stock"])


@router.post("/{item_id}/movements", response_model=MovementOut, status_code=status.HTTP_201_CREATED)
async def record_movement(
    item_id: int,
    body: MovementIn,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> MovementOut:
    return await movement_service.record_movement(session, item_id, body, user)


@router.get("/{item_id}/movements", response_model=list[MovementOut], dependencies=[Depends(get_current_user)])
async def list_movements(item_id: int, session: AsyncSession = Depends(get_session)) -> list[MovementOut]:
    return await movement_service.list_movements(session, item_id)


@router.get("/{item_id}/stock", response_model=ItemStockOut, dependencies=[Depends(get_current_user)])
async def item_stock(item_id: int, session: AsyncSession = Depends(get_session)) -> ItemStockOut:
    return await movement_service.item_stock(session, item_id)
