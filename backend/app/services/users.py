"""User accounts as seen by managers."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User


async def list_users(session: AsyncSession, role: str | None = None) -> list[User]:
    """All users sorted by name, optionally only one role."""
    query = select(User).order_by(User.full_name, User.id)
    if role is not None:
        query = query.where(User.role == role)
    result = await session.scalars(query)
    return list(result)
