"""User endpoints and location assignments.

GET    /users                                    list users (manager); ?role=staff or ?role=manager
GET    /users/{user_id}/locations                where the user can act (manager, or that user)
PUT    /users/{user_id}/locations/{location_id}  assign staff to a location (manager)
DELETE /users/{user_id}/locations/{location_id}  remove the assignment (manager)
"""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import get_current_user, get_session, require_manager
from app.models import Location, User
from app.schemas import LocationOut, UserOut
from app.services import assignments as assignment_service
from app.services import users as user_service

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserOut], dependencies=[Depends(require_manager)])
async def list_users(
    role: Literal["manager", "staff"] | None = None,
    session: AsyncSession = Depends(get_session),
) -> list[User]:
    return await user_service.list_users(session, role)


@router.get("/{user_id}/locations", response_model=list[LocationOut])
async def list_user_locations(
    user_id: int,
    current: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> list[Location]:
    if current.role != "manager" and current.id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="You can only view your own locations"
        )
    return await assignment_service.locations_of_user(session, user_id)


@router.put("/{user_id}/locations/{location_id}", status_code=status.HTTP_204_NO_CONTENT)
async def assign_location(
    user_id: int,
    location_id: int,
    manager: User = Depends(require_manager),
    session: AsyncSession = Depends(get_session),
) -> None:
    await assignment_service.assign(session, user_id, location_id, manager.id)


@router.delete(
    "/{user_id}/locations/{location_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_manager)],
)
async def unassign_location(
    user_id: int, location_id: int, session: AsyncSession = Depends(get_session)
) -> None:
    await assignment_service.unassign(session, user_id, location_id)
