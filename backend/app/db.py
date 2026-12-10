"""Database engine, session factory and the declarative base for all models."""

from datetime import datetime

from sqlalchemy import DateTime, MetaData, Text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.config import settings

# Naming pattern for constraints and indexes, e.g. ck_stock_movements_quantity_sign.
NAMING_CONVENTION = {
    "pk": "pk_%(table_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "ix": "ix_%(table_name)s_%(column_0_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)

    # Maps Python `str` to Postgres text and `datetime` to timestamptz.
    type_annotation_map = {
        str: Text,
        datetime: DateTime(timezone=True),
    }


# Hosted databases close idle connections. pool_pre_ping checks a connection before each use and
# replaces a closed one; without it, the next request on it fails with a 500.
engine = create_async_engine(settings.database_url, pool_pre_ping=True)

# Keeps objects readable after commit instead of reloading them.
SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
