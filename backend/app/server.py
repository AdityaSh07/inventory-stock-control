"""Production entry point: the API under /api, and the built React site everywhere else.

Build the site first (npm run build in frontend/), then run from the backend/ folder:
    uvicorn app.server:app
"""

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse

from app.main import app as api

DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)  # the API has its own /api/docs
app.mount("/api", api)


@app.get("/{path:path}")
async def website(path: str) -> FileResponse:
    """A built file if there is one, otherwise index.html, where React picks the page to show."""
    file = (DIST / path).resolve()
    if file.is_relative_to(DIST) and file.is_file():  # never a file outside dist
        return FileResponse(file)
    return FileResponse(DIST / "index.html")
