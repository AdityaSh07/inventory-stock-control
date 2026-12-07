"""Auth endpoints. Tokens travel only in cookies, never in response bodies.

POST /auth/register create a staff user, then log them in like /auth/login
POST /auth/login    set access + refresh cookies, return the user
POST /auth/refresh  rotate the refresh cookie, set a new access cookie
POST /auth/logout   revoke the refresh token, clear both cookies
GET  /auth/me       the logged-in user
"""

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.cookies import clear_auth_cookies, set_auth_cookies
from app.deps import get_current_user, get_session
from app.models import User
from app.schemas import LoginRequest, RegisterRequest, UserOut
from app.services import auth as auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


def _unauthorized_clearing_cookies(detail: str) -> JSONResponse:
    """401 that also removes the client's (now useless) auth cookies."""
    response = JSONResponse(status_code=status.HTTP_401_UNAUTHORIZED, content={"detail": detail})
    clear_auth_cookies(response)
    return response


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def register(
    body: RegisterRequest, response: Response, session: AsyncSession = Depends(get_session)
) -> User:
    try:
        user, tokens = await auth_service.register(session, body.email, body.full_name, body.password)
    except auth_service.EmailTakenError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
    set_auth_cookies(response, tokens)
    return user


@router.post("/login", response_model=UserOut)
async def login(
    body: LoginRequest, response: Response, session: AsyncSession = Depends(get_session)
) -> User:
    try:
        user, tokens = await auth_service.login(session, body.email, body.password)
    except auth_service.AuthError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))
    set_auth_cookies(response, tokens)
    return user


@router.post("/refresh", status_code=status.HTTP_204_NO_CONTENT)
async def refresh(request: Request, session: AsyncSession = Depends(get_session)) -> Response:
    raw_token = request.cookies.get(settings.refresh_cookie_name)
    if not raw_token:
        return _unauthorized_clearing_cookies("No refresh token")
    try:
        tokens = await auth_service.refresh(session, raw_token)
    except auth_service.AuthError as e:
        return _unauthorized_clearing_cookies(str(e))
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    set_auth_cookies(response, tokens)
    return response


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(request: Request, session: AsyncSession = Depends(get_session)) -> Response:
    raw_token = request.cookies.get(settings.refresh_cookie_name)
    if raw_token:
        await auth_service.logout(session, raw_token)
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_auth_cookies(response)
    return response


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)) -> User:
    return user
