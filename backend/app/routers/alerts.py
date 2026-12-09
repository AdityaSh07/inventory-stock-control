"""Low-stock alert endpoints. Anyone logged in can see alerts; only managers can dismiss.

GET  /alerts                     items in alert, by name
GET  /alerts/count               how many, for the navigation badge
POST /alerts/{item_id}/dismiss   dismiss one item's alert (manager); 204 even if there was nothing
                                 to dismiss, but a dismissal is only saved for a real alert
"""

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import get_current_user, get_session, require_manager
from app.models import User
from app.schemas import AlertCountOut, AlertOut
from app.services import alerts as alert_service

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=list[AlertOut], dependencies=[Depends(get_current_user)])
async def list_alerts(session: AsyncSession = Depends(get_session)) -> list[AlertOut]:
    return await alert_service.list_alerts(session)


@router.get("/count", response_model=AlertCountOut, dependencies=[Depends(get_current_user)])
async def count_alerts(session: AsyncSession = Depends(get_session)) -> AlertCountOut:
    return AlertCountOut(count=await alert_service.count_alerts(session))


@router.post("/{item_id}/dismiss", status_code=status.HTTP_204_NO_CONTENT)
async def dismiss_alert(
    item_id: int,
    manager: User = Depends(require_manager),
    session: AsyncSession = Depends(get_session),
) -> None:
    await alert_service.dismiss(session, item_id, manager)
