"""Where a user may record stock movements: managers everywhere, staff only at assigned locations."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User, UserLocation


async def can_act_at(session: AsyncSession, user: User, location_id: int) -> bool:
    if user.role == "manager":
        return True
    assigned = await session.scalar(
        select(UserLocation.user_id).where(
            UserLocation.user_id == user.id, UserLocation.location_id == location_id
        )
    )
    return assigned is not None
