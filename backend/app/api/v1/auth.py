from fastapi import APIRouter, Depends, Header, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.core.config import settings
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.rate_limit import rate_limit_login, rate_limit_register
from app.core.security import constant_time_equals, generate_csrf_token
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordRequest,
    ChangePasswordResponse,
    LoginRequest,
    RegisterRequest,
    SessionListResponse,
    TokenResponse,
    UserOut,
)
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])

REFRESH_COOKIE_NAME = "softhour_refresh_token"
CSRF_COOKIE_NAME = "softhour_csrf_token"
REFRESH_COOKIE_PATH = f"{settings.API_V1_PREFIX}/auth"


def _set_auth_cookies(response: Response, refresh_token: str) -> None:
    max_age = settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path=REFRESH_COOKIE_PATH,
        domain=settings.COOKIE_DOMAIN,
        max_age=max_age,
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=generate_csrf_token(),
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path="/",
        domain=settings.COOKIE_DOMAIN,
        max_age=max_age,
    )


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=REFRESH_COOKIE_PATH,
        domain=settings.COOKIE_DOMAIN,
    )
    response.delete_cookie(
        key=CSRF_COOKIE_NAME,
        path="/",
        domain=settings.COOKIE_DOMAIN,
    )


def _validate_origin_and_csrf(request: Request, x_csrf_token: str | None) -> None:
    origin = request.headers.get("origin")
    if origin and origin not in settings.CORS_ORIGINS:
        raise ForbiddenError(code="INVALID_ORIGIN", message="Request origin is not allowed.")

    csrf_cookie = request.cookies.get(CSRF_COOKIE_NAME)
    if not csrf_cookie or not x_csrf_token or not constant_time_equals(csrf_cookie, x_csrf_token):
        raise ForbiddenError(
            code="CSRF_VALIDATION_FAILED",
            message="CSRF token validation failed.",
        )


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user account",
    dependencies=[Depends(rate_limit_register)],
)
def register(
    payload: RegisterRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> TokenResponse:
    user, access_token, refresh_token = auth_service.register_user(
        db,
        name=payload.name,
        email=payload.email,
        password=payload.password,
    )
    _set_auth_cookies(response, refresh_token)
    return TokenResponse(access_token=access_token, user=UserOut.model_validate(user))


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Authenticate with email and password",
    dependencies=[Depends(rate_limit_login)],
)
def login(
    payload: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> TokenResponse:
    user, access_token, refresh_token = auth_service.authenticate_user(
        db,
        email=payload.email,
        password=payload.password,
    )
    _set_auth_cookies(response, refresh_token)
    return TokenResponse(access_token=access_token, user=UserOut.model_validate(user))


@router.post(
    "/refresh",
    response_model=TokenResponse,
    summary="Rotate refresh session and issue a new access token",
)
def refresh(
    request: Request,
    response: Response,
    x_csrf_token: str | None = Header(default=None, alias="X-CSRF-Token"),
    db: Session = Depends(get_db),
) -> TokenResponse:
    _validate_origin_and_csrf(request, x_csrf_token)

    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if not raw_refresh:
        raise UnauthorizedError(
            code="MISSING_REFRESH_TOKEN",
            message="Refresh session cookie is missing.",
        )

    try:
        user, access_token, new_refresh = auth_service.refresh_user_session(
            db,
            raw_refresh_token=raw_refresh,
        )
    except UnauthorizedError:
        _clear_auth_cookies(response)
        raise

    _set_auth_cookies(response, new_refresh)
    return TokenResponse(access_token=access_token, user=UserOut.model_validate(user))


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revoke current refresh session and clear cookies",
)
def logout(
    request: Request,
    x_csrf_token: str | None = Header(default=None, alias="X-CSRF-Token"),
    db: Session = Depends(get_db),
) -> Response:
    if request.cookies.get(CSRF_COOKIE_NAME) or request.cookies.get(REFRESH_COOKIE_NAME):
        _validate_origin_and_csrf(request, x_csrf_token)

    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    auth_service.revoke_refresh_session(db, raw_refresh_token=raw_refresh)

    resp = Response(status_code=status.HTTP_204_NO_CONTENT)
    _clear_auth_cookies(resp)
    return resp


@router.get(
    "/me",
    response_model=UserOut,
    summary="Get the currently authenticated user's profile",
)
def get_me(current_user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(current_user)


@router.post(
    "/change-password",
    response_model=ChangePasswordResponse,
    summary="Change the authenticated user's password and revoke other active sessions",
)
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChangePasswordResponse:
    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    result, revoked_current = auth_service.change_password(
        db,
        user=current_user,
        payload=payload,
        current_raw_refresh_token=raw_refresh,
    )
    if revoked_current:
        _clear_auth_cookies(response)
    return result


@router.get(
    "/sessions",
    response_model=SessionListResponse,
    summary="List active refresh sessions for the authenticated user",
)
def list_sessions(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionListResponse:
    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    return auth_service.list_active_sessions(
        db,
        user=current_user,
        current_raw_refresh_token=raw_refresh,
    )


@router.delete(
    "/sessions/{session_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revoke an active refresh session for the authenticated user",
)
def revoke_session(
    session_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    revoked_current = auth_service.revoke_session_by_id(
        db,
        user=current_user,
        session_id=session_id,
        current_raw_refresh_token=raw_refresh,
    )
    resp = Response(status_code=status.HTTP_204_NO_CONTENT)
    if revoked_current:
        _clear_auth_cookies(resp)
    return resp
