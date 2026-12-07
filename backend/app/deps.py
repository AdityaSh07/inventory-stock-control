"""FastAPI dependencies: database session, current user, role checks."""

from collections.abc import AsyncIterator

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import SessionLocal
from app.models import User
from app.security import decode_access_token


async def get_session() -> AsyncIterator[AsyncSession]:
    """One session per request, closed when the request ends."""
    async with SessionLocal() as session:
        yield session


def unauthorized(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=detail)


async def get_current_user(request: Request, session: AsyncSession = Depends(get_session)) -> User:
    """Load the active user named by the access-token cookie."""
    token = request.cookies.get(settings.access_cookie_name)
    if not token:
        raise unauthorized("Not authenticated")
    user_id = decode_access_token(token)
    if user_id is None:
        raise unauthorized("Invalid or expired access token")
    user = await session.get(User, user_id)
    if user is None or not user.is_active:
        raise unauthorized("User not found or deactivated")
    return user


async def require_manager(user: User = Depends(get_current_user)) -> User:
    if user.role != "manager":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Managers only")
    return user
