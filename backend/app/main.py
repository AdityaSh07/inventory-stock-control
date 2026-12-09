"""FastAPI application: creates the app and mounts the routers.

Run from the backend/ folder:
    uvicorn app.main:app --reload
"""

from fastapi import FastAPI

from app.errors import register_error_handlers
from app.routers import alerts, auth, categories, dashboard, items, locations, movements, users

app = FastAPI(title="Inventory & Stock Control API")

register_error_handlers(app)

app.include_router(auth.router)
app.include_router(categories.router)
app.include_router(locations.router)
app.include_router(users.router)
app.include_router(items.router)
app.include_router(movements.router)
app.include_router(alerts.router)
app.include_router(dashboard.router)


@app.get("/health", tags=["health"])
async def health() -> dict[str, str]:
    return {"status": "ok"}
