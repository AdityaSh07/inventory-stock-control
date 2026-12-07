"""Create a user from the command line (e.g. the first manager).

Usage, from the backend/ folder:
    python -m app.create_user --email asha@example.com --name "Asha Rao" --role manager
The password is asked for interactively, so it never appears in shell history.
"""

import argparse
import asyncio
import getpass

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import func, select

from app.db import SessionLocal, engine
from app.models import User
from app.schemas import PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, normalise_email
from app.security import hash_password

_email_adapter = TypeAdapter(EmailStr)


async def create_user(email: str, full_name: str, role: str, password: str) -> None:
    async with SessionLocal() as session:
        if await session.scalar(select(User.id).where(func.lower(User.email) == email)):
            raise SystemExit(f"A user with email {email} already exists.")
        session.add(User(email=email, full_name=full_name, role=role, password_hash=hash_password(password)))
        await session.commit()
    await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--role", choices=["manager", "staff"], required=True)
    args = parser.parse_args()

    try:
        email = normalise_email(_email_adapter.validate_python(normalise_email(args.email)))
    except ValidationError:
        raise SystemExit(f"Not a valid email address: {args.email}")
    full_name = args.name.strip()
    if not full_name:
        raise SystemExit("Name cannot be blank.")

    password = getpass.getpass(f"Password ({PASSWORD_MIN_LENGTH}-{PASSWORD_MAX_LENGTH} characters): ")
    if not PASSWORD_MIN_LENGTH <= len(password) <= PASSWORD_MAX_LENGTH:
        raise SystemExit(f"Password must be {PASSWORD_MIN_LENGTH}-{PASSWORD_MAX_LENGTH} characters.")
    if password != getpass.getpass("Repeat password: "):
        raise SystemExit("Passwords do not match.")

    asyncio.run(create_user(email, full_name, args.role, password))
    print(f"Created {args.role} {email}.")


if __name__ == "__main__":
    main()
