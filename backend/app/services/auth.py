"""Login, refresh-token rotation with reuse detection, and logout."""

import logging
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import RefreshToken, User
from app.security import (
    create_access_token,
    hash_password,
    hash_refresh_token,
    new_refresh_token,
    password_needs_rehash,
    verify_password,
)

logger = logging.getLogger(__name__)


class AuthError(Exception):
    """Login or refresh refused; the message is safe to show to the client."""


class EmailTakenError(Exception):
    """Registration refused because the email is already in use."""


@dataclass
class IssuedTokens:
    access_token: str
    refresh_token: str | None  # raw value, only ever sent to the client; None = keep the one it has
    refresh_expires_at: datetime


async def _issue_tokens(
    session: AsyncSession, user_id: int, expires_at: datetime
) -> tuple[IssuedTokens, RefreshToken]:
    """Add a new refresh-token row and build the tokens (caller commits)."""
    raw, token_hash = new_refresh_token()
    row = RefreshToken(user_id=user_id, token_hash=token_hash, expires_at=expires_at)
    session.add(row)
    await session.flush()  # assigns row.id
    tokens = IssuedTokens(
        access_token=create_access_token(user_id),
        refresh_token=raw,
        refresh_expires_at=expires_at,
    )
    return tokens, row


async def _start_session(session: AsyncSession, user: User) -> IssuedTokens:
    """Issue tokens for a new session lasting refresh_token_days and commit."""
    expires_at = datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_days)
    tokens, _ = await _issue_tokens(session, user.id, expires_at)
    await session.commit()
    return tokens


async def register(
    session: AsyncSession, email: str, full_name: str, password: str
) -> tuple[User, IssuedTokens]:
    """Create a staff user and log them in. Managers are never self-registered."""
    if await session.scalar(select(User.id).where(func.lower(User.email) == email)):
        raise EmailTakenError("Email is already registered")

    user = User(email=email, full_name=full_name, role="staff", password_hash=hash_password(password))
    session.add(user)
    try:
        await session.flush()  # the unique email index catches a simultaneous registration
    except IntegrityError:
        await session.rollback()
        raise EmailTakenError("Email is already registered")

    return user, await _start_session(session, user)


async def login(session: AsyncSession, email: str, password: str) -> tuple[User, IssuedTokens]:
    """Check credentials and start a new session."""
    user = await session.scalar(select(User).where(func.lower(User.email) == email))
    if not verify_password(password, user.password_hash if user else None):
        raise AuthError("Invalid email or password")
    if not user.is_active:
        raise AuthError("Account is deactivated")

    if password_needs_rehash(user.password_hash):
        user.password_hash = hash_password(password)

    return user, await _start_session(session, user)


async def _was_just_swapped(session: AsyncSession, token: RefreshToken) -> bool:
    """True if this revoked token was swapped for a new one in the last few seconds, and that new
    one has not been revoked since. That is a second tab that sent the old token before the first
    tab's new one reached the browser. A token revoked by logout has no replacement, so it never
    qualifies.
    """
    if token.replaced_by_id is None:
        return False
    age = datetime.now(timezone.utc) - token.revoked_at
    if age > timedelta(seconds=settings.refresh_grace_seconds):
        return False
    replacement = await session.get(RefreshToken, token.replaced_by_id)
    return replacement is not None and replacement.revoked_at is None


async def refresh(session: AsyncSession, raw_token: str) -> IssuedTokens:
    """Swap a refresh token for new tokens; the old refresh token is revoked.

    The new refresh token keeps the old expiry (absolute session lifetime).
    A token that was already revoked being used again means a copy exists:
    every session of that user is revoked. The exception is a token swapped only
    seconds ago (see _was_just_swapped), which still gets an access token.
    """
    token = await session.scalar(
        select(RefreshToken)
        .where(RefreshToken.token_hash == hash_refresh_token(raw_token))
        .with_for_update()  # two refreshes with the same token run one after the other
    )
    if token is None:
        raise AuthError("Invalid refresh token")

    second_tab = await _was_just_swapped(session, token)
    if token.revoked_at is not None and not second_tab:
        await session.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == token.user_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=func.now())
        )
        await session.commit()
        logger.warning("Refresh token reuse detected for user %s; all sessions revoked", token.user_id)
        raise AuthError("Refresh token reuse detected; all sessions revoked")

    if token.expires_at <= datetime.now(timezone.utc):
        raise AuthError("Refresh token expired")

    user = await session.get(User, token.user_id)
    if user is None or not user.is_active:
        raise AuthError("Account is deactivated")

    if second_tab:
        # The first tab's new refresh token is already in the browser, which both tabs share. Not
        # giving out another one limits a stolen token to a single short-lived access token.
        return IssuedTokens(create_access_token(user.id), None, token.expires_at)

    tokens, new_row = await _issue_tokens(session, user.id, token.expires_at)
    token.revoked_at = func.now()
    token.replaced_by_id = new_row.id
    await session.commit()
    return tokens


async def logout(session: AsyncSession, raw_token: str) -> None:
    """Revoke one refresh token. Unknown or already revoked tokens are ignored."""
    await session.execute(
        update(RefreshToken)
        .where(
            RefreshToken.token_hash == hash_refresh_token(raw_token),
            RefreshToken.revoked_at.is_(None),
        )
        .values(revoked_at=func.now())
    )
    await session.commit()
