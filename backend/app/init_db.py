"""Create the database schema (tables, constraints, triggers, view).

Usage, from the backend/ folder:
    python -m app.init_db            # create anything that is missing
    python -m app.init_db --reset    # drop everything first, then create
"""

import argparse
import asyncio

from app import models  # noqa: F401  (registers every table on Base.metadata)
from app.db import Base, engine


async def init_db(reset: bool) -> None:
    async with engine.begin() as conn:
        if reset:
            await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--reset",
        action="store_true",
        help="drop all tables and data first (development only)",
    )
    args = parser.parse_args()

    asyncio.run(init_db(reset=args.reset))
    print("Schema reset and created." if args.reset else "Schema created (existing tables left as they were).")


if __name__ == "__main__":
    main()
