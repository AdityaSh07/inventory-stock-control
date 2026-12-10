"""CSV import and export.

POST /import/items      create many items (manager)
POST /import/receipts   record many receipts (staff: only at their assigned locations)
GET  /export/stock      on hand of every item at every location, as a CSV file

Both imports save every good row and report each bad one with its row number and reason.
"""

from fastapi import APIRouter, Depends, Response, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import get_current_user, get_session, require_manager
from app.models import User
from app.schemas import ImportReportOut
from app.services import csv_export, csv_import
from app.services.csv_reader import MAX_FILE_BYTES

router = APIRouter(tags=["csv"])


@router.post("/import/items", response_model=ImportReportOut)
async def import_items(
    file: UploadFile,
    manager: User = Depends(require_manager),
    session: AsyncSession = Depends(get_session),
) -> ImportReportOut:
    # one byte over the limit is enough to know the file is too big
    data = await file.read(MAX_FILE_BYTES + 1)
    return await csv_import.import_items(session, data, manager.id)


@router.post("/import/receipts", response_model=ImportReportOut)
async def import_receipts(
    file: UploadFile,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> ImportReportOut:
    data = await file.read(MAX_FILE_BYTES + 1)
    return await csv_import.import_receipts(session, data, user)


@router.get("/export/stock", dependencies=[Depends(get_current_user)])
async def export_stock(session: AsyncSession = Depends(get_session)) -> Response:
    filename, content = await csv_export.export_stock(session)
    return Response(
        content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
