"""User endpoints. Managers only.

GET /users              list users, sorted by name; ?role=staff or ?role=manager to filter
"""

from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import get_session, require_manager
from app.models import User
from app.schemas import UserOut
from app.services import users as user_service

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserOut], dependencies=[Depends(require_manager)])
async def list_users(
    role: Literal["manager", "staff"] | None = None,
    session: AsyncSession = Depends(get_session),
) -> list[User]:
    return await user_service.list_users(session, role)
