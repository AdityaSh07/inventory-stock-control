"""Category list maintained by managers."""

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.errors import ConflictError, NotFoundError
from app.models import Category


async def list_categories(session: AsyncSession) -> list[Category]:
    result = await session.scalars(select(Category).order_by(Category.name))
    return list(result)


async def _ensure_name_free(session: AsyncSession, name: str, exclude_id: int | None = None) -> None:
    """Refuse a name already used by another category, ignoring case."""
    query = select(Category.id).where(func.lower(Category.name) == name.lower())
    if exclude_id is not None:
        query = query.where(Category.id != exclude_id)
    if await session.scalar(query):
        raise ConflictError(f"Category '{name}' already exists")


async def _commit_or_conflict(session: AsyncSession, name: str) -> None:
    """Commit; the unique index catches a duplicate created at the same moment."""
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise ConflictError(f"Category '{name}' already exists")


async def create_category(session: AsyncSession, name: str) -> Category:
    await _ensure_name_free(session, name)
    category = Category(name=name)
    session.add(category)
    await _commit_or_conflict(session, name)
    return category


async def rename_category(session: AsyncSession, category_id: int, name: str) -> Category:
    category = await session.get(Category, category_id)
    if category is None:
        raise NotFoundError("Category not found")
    await _ensure_name_free(session, name, exclude_id=category_id)
    category.name = name
    await _commit_or_conflict(session, name)
    return category
