"""Password hashing, access tokens (JWT) and refresh tokens."""

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from jose import JWTError, jwt

from app.config import settings

_hasher = PasswordHasher()

# Hash of a throwaway password, checked when a login email does not exist.
_DUMMY_HASH = _hasher.hash("dummy-password")


# ---------------------------------------------------------------------------
# Passwords (argon2)
# ---------------------------------------------------------------------------

def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    """Check a password against its hash.

    With no hash (unknown email) the dummy hash is checked anyway, so the
    answer takes as long as for a real user, and False is returned.
    """
    if password_hash is None:
        try:
            _hasher.verify(_DUMMY_HASH, password)
        except VerifyMismatchError:
            pass
        return False
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def password_needs_rehash(password_hash: str) -> bool:
    """True if the hash was made with older argon2 parameters than the current ones."""
    return _hasher.check_needs_rehash(password_hash)


# ---------------------------------------------------------------------------
# Access tokens (JWT, short-lived, carry only the user id)
# ---------------------------------------------------------------------------

def create_access_token(user_id: int) -> str:
    now = datetime.now(timezone.utc)
    claims = {
        "sub": str(user_id),
        "type": "access",
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_minutes),
    }
    return jwt.encode(claims, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> int | None:
    """Return the user id from a valid, unexpired access token, else None."""
    try:
        claims = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except JWTError:
        return None
    if claims.get("type") != "access":
        return None
    try:
        return int(claims["sub"])
    except (KeyError, ValueError):
        return None


# ---------------------------------------------------------------------------
# Refresh tokens (random string; only its SHA-256 hash is stored)
# ---------------------------------------------------------------------------

def new_refresh_token() -> tuple[str, str]:
    """Return (raw token for the client, hash for the database)."""
    raw = secrets.token_urlsafe(32)
    return raw, hash_refresh_token(raw)


def hash_refresh_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()
