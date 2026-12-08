"""Category endpoints. Anyone logged in can read; only managers can change.

GET   /categories        list, sorted by name
POST  /categories        create (manager)
PATCH /categories/{id}   rename (manager)
"""

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import get_current_user, get_session, require_manager
from app.models import Category
from app.schemas import CategoryIn, CategoryOut
from app.services import categories as category_service

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("", response_model=list[CategoryOut], dependencies=[Depends(get_current_user)])
async def list_categories(session: AsyncSession = Depends(get_session)) -> list[Category]:
    return await category_service.list_categories(session)


@router.post(
    "",
    response_model=CategoryOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_manager)],
)
async def create_category(body: CategoryIn, session: AsyncSession = Depends(get_session)) -> Category:
    return await category_service.create_category(session, body.name)


@router.patch("/{category_id}", response_model=CategoryOut, dependencies=[Depends(require_manager)])
async def rename_category(
    category_id: int, body: CategoryIn, session: AsyncSession = Depends(get_session)
) -> Category:
    return await category_service.rename_category(session, category_id, body.name)
