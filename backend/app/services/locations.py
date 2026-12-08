"""Locations (warehouses, retail floors, sites) maintained by managers."""

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.errors import ConflictError, NotFoundError
from app.models import Location


async def list_locations(session: AsyncSession) -> list[Location]:
    result = await session.scalars(select(Location).order_by(Location.name))
    return list(result)


async def _ensure_name_free(session: AsyncSession, name: str, exclude_id: int | None = None) -> None:
    """Refuse a name already used by another location, ignoring case."""
    query = select(Location.id).where(func.lower(Location.name) == name.lower())
    if exclude_id is not None:
        query = query.where(Location.id != exclude_id)
    if await session.scalar(query):
        raise ConflictError(f"Location name '{name}' already exists")


async def _commit_or_conflict(session: AsyncSession) -> None:
    """Commit; the unique constraints catch a duplicate created at the same moment."""
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise ConflictError("Location name or code already exists")


async def create_location(session: AsyncSession, name: str, code: str) -> Location:
    await _ensure_name_free(session, name)
    if await session.scalar(select(Location.id).where(Location.code == code)):
        raise ConflictError(f"Location code '{code}' already exists")
    location = Location(name=name, code=code)
    session.add(location)
    await _commit_or_conflict(session)
    return location


async def rename_location(session: AsyncSession, location_id: int, name: str) -> Location:
    location = await session.get(Location, location_id)
    if location is None:
        raise NotFoundError("Location not found")
    await _ensure_name_free(session, name, exclude_id=location_id)
    location.name = name
    await _commit_or_conflict(session)
    return location
