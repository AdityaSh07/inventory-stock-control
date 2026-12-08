"""Which staff are assigned to which locations. Managers act at every location without rows."""

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.errors import ConflictError, NotFoundError
from app.models import Location, User, UserLocation


async def _get_user(session: AsyncSession, user_id: int) -> User:
    user = await session.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    return user


async def _get_location(session: AsyncSession, location_id: int) -> Location:
    location = await session.get(Location, location_id)
    if location is None:
        raise NotFoundError("Location not found")
    return location


async def assign(session: AsyncSession, user_id: int, location_id: int, manager_id: int) -> None:
    """Assign a staff member to a location. Assigning twice changes nothing."""
    user = await _get_user(session, user_id)
    await _get_location(session, location_id)
    if user.role != "staff":
        raise ConflictError("Managers already have access to every location")
    if not user.is_active:
        raise ConflictError("User is deactivated")
    await session.execute(
        insert(UserLocation)
        .values(user_id=user_id, location_id=location_id, assigned_by=manager_id)
        .on_conflict_do_nothing(index_elements=["user_id", "location_id"])
    )
    await session.commit()


async def unassign(session: AsyncSession, user_id: int, location_id: int) -> None:
    """Remove an assignment. Removing one that does not exist changes nothing."""
    await _get_user(session, user_id)
    await _get_location(session, location_id)
    await session.execute(
        delete(UserLocation).where(
            UserLocation.user_id == user_id, UserLocation.location_id == location_id
        )
    )
    await session.commit()


async def locations_of_user(session: AsyncSession, user_id: int) -> list[Location]:
    """Locations where the user can act: all of them for a manager, assigned ones for staff."""
    user = await _get_user(session, user_id)
    query = select(Location).order_by(Location.name)
    if user.role != "manager":
        query = query.join(UserLocation, UserLocation.location_id == Location.id).where(
            UserLocation.user_id == user_id
        )
    result = await session.scalars(query)
    return list(result)


async def staff_at_location(session: AsyncSession, location_id: int) -> list[User]:
    """Staff assigned to a location, sorted by name."""
    await _get_location(session, location_id)
    result = await session.scalars(
        select(User)
        .join(UserLocation, UserLocation.user_id == User.id)
        .where(UserLocation.location_id == location_id)
        .order_by(User.full_name, User.id)
    )
    return list(result)
