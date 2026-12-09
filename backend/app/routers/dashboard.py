"""Dashboard endpoint, for anyone logged in.

GET /dashboard   headline numbers, stock by category and by location, weekly receipts and issues
"""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import get_current_user, get_session
from app.schemas import DashboardOut
from app.services import dashboard as dashboard_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("", response_model=DashboardOut, dependencies=[Depends(get_current_user)])
async def get_dashboard(session: AsyncSession = Depends(get_session)) -> DashboardOut:
    return await dashboard_service.get_dashboard(session)
