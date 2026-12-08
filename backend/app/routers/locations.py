"""Location endpoints. Anyone logged in can read; only managers can change.

GET   /locations        list, sorted by name
POST  /locations        create (manager)
PATCH /locations/{id}   rename (manager); the code cannot change
"""

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import get_current_user, get_session, require_manager
from app.models import Location
from app.schemas import LocationCreate, LocationOut, LocationRename
from app.services import locations as location_service

router = APIRouter(prefix="/locations", tags=["locations"])


@router.get("", response_model=list[LocationOut], dependencies=[Depends(get_current_user)])
async def list_locations(session: AsyncSession = Depends(get_session)) -> list[Location]:
    return await location_service.list_locations(session)


@router.post(
    "",
    response_model=LocationOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_manager)],
)
async def create_location(body: LocationCreate, session: AsyncSession = Depends(get_session)) -> Location:
    return await location_service.create_location(session, body.name, body.code)


@router.patch("/{location_id}", response_model=LocationOut, dependencies=[Depends(require_manager)])
async def rename_location(
    location_id: int, body: LocationRename, session: AsyncSession = Depends(get_session)
) -> Location:
    return await location_service.rename_location(session, location_id, body.name)
