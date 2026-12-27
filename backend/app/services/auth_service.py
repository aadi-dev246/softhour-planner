from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import AppException, ConflictError, ResourceNotFoundError, UnauthorizedError
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.garden import GardenProfile
from app.models.refresh_session import RefreshSession
from app.models.user import User, UserPreference
from app.schemas.auth import (
    ActiveSessionOut,
    ChangePasswordRequest,
    ChangePasswordResponse,
    SessionListResponse,
)
from app.services.budget_service import ensure_default_categories


def normalize_email(email: str) -> str:
    return email.strip().lower()


def _utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _issue_session_tokens(db: Session, user: User) -> tuple[str, str]:
    access_token = create_access_token(user.id)
    raw_refresh, token_id, expires_at = create_refresh_token(user.id)
    session = RefreshSession(
        user_id=user.id,
        token_id=token_id,
        token_hash=hash_token(raw_refresh),
        expires_at=expires_at,
    )
    db.add(session)
    return access_token, raw_refresh


def register_user(
    db: Session,
    *,
    name: str,
    email: str,
    password: str,
) -> tuple[User, str, str]:
    normalized_email = normalize_email(email)

    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise ConflictError(message="An account with this email already exists.")

    user = User(
        email=normalized_email,
        password_hash=hash_password(password),
        display_name=name.strip(),
    )
    db.add(user)
    db.flush()

    prefs = UserPreference(user_id=user.id)
    garden = GardenProfile(user_id=user.id)
    db.add_all([prefs, garden])
    ensure_default_categories(db, user.id)

    access_token, raw_refresh = _issue_session_tokens(db, user)
    db.commit()

    created_user = db.scalar(
        select(User)
        .options(joinedload(User.preferences))
        .where(User.id == user.id)
    )
    assert created_user is not None
    return created_user, access_token, raw_refresh


def authenticate_user(
    db: Session,
    *,
    email: str,
    password: str,
) -> tuple[User, str, str]:
    normalized_email = normalize_email(email)
    user = db.scalar(
        select(User)
        .options(joinedload(User.preferences))
        .where(User.email == normalized_email)
    )

    if user is None or not user.is_active or not verify_password(password, user.password_hash):
        raise UnauthorizedError(
            code="INVALID_CREDENTIALS",
            message="Invalid email or password.",
        )

    access_token, raw_refresh = _issue_session_tokens(db, user)
    db.commit()
    return user, access_token, raw_refresh


def refresh_user_session(db: Session, *, raw_refresh_token: str) -> tuple[User, str, str]:
    payload = decode_token(raw_refresh_token, expected_type="refresh")
    token_id = str(payload["jti"])
    user_id = int(payload["sub"])
    now = _utc_now_naive()

    session = db.scalar(select(RefreshSession).where(RefreshSession.token_id == token_id))
    if session is None or session.user_id != user_id:
        raise UnauthorizedError(
            code="INVALID_REFRESH_TOKEN",
            message="Invalid or expired refresh session.",
        )

    if session.token_hash != hash_token(raw_refresh_token):
        raise UnauthorizedError(
            code="INVALID_REFRESH_TOKEN",
            message="Invalid or expired refresh session.",
        )

    # Reuse detection: if an already-revoked token is replayed, revoke all active user sessions.
    if session.revoked_at is not None:
        db.execute(
            update(RefreshSession)
            .where(RefreshSession.user_id == user_id, RefreshSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        db.commit()
        raise UnauthorizedError(
            code="REFRESH_TOKEN_REUSED",
            message="Refresh session has been revoked.",
        )

    if session.expires_at <= now:
        session.revoked_at = now
        db.commit()
        raise UnauthorizedError(
            code="TOKEN_EXPIRED",
            message="Refresh session has expired.",
        )

    user = db.scalar(
        select(User)
        .options(joinedload(User.preferences))
        .where(User.id == user_id)
    )
    if user is None or not user.is_active:
        raise UnauthorizedError(
            code="UNAUTHORIZED",
            message="User account is unavailable.",
        )

    # Rotate: revoke the used session and issue a fresh one atomically.
    session.revoked_at = now
    session.last_used_at = now
    access_token, new_refresh = _issue_session_tokens(db, user)
    db.commit()
    return user, access_token, new_refresh


def revoke_refresh_session(db: Session, *, raw_refresh_token: Optional[str]) -> None:
    if not raw_refresh_token:
        return

    token_hash_val = hash_token(raw_refresh_token)
    session = db.scalar(
        select(RefreshSession).where(RefreshSession.token_hash == token_hash_val)
    )
    if session is not None and session.revoked_at is None:
        session.revoked_at = _utc_now_naive()
        db.commit()


def _resolve_current_session_id(
    db: Session,
    *,
    user_id: int,
    raw_refresh_token: Optional[str],
) -> Optional[int]:
    if not raw_refresh_token:
        return None
    token_hash_val = hash_token(raw_refresh_token)
    now = _utc_now_naive()
    return db.scalar(
        select(RefreshSession.id).where(
            RefreshSession.user_id == user_id,
            RefreshSession.token_hash == token_hash_val,
            RefreshSession.revoked_at.is_(None),
            RefreshSession.expires_at > now,
        )
    )


def change_password(
    db: Session,
    *,
    user: User,
    payload: ChangePasswordRequest,
    current_raw_refresh_token: Optional[str] = None,
) -> tuple[ChangePasswordResponse, bool]:
    if not verify_password(payload.current_password, user.password_hash):
        raise UnauthorizedError(
            code="INVALID_CURRENT_PASSWORD",
            message="Current password is incorrect.",
        )

    if verify_password(payload.new_password, user.password_hash):
        raise AppException(
            code="SAME_PASSWORD",
            message="New password must be different from your current password.",
            status_code=422,
        )

    now = _utc_now_naive()
    current_session_id = _resolve_current_session_id(
        db,
        user_id=user.id,
        raw_refresh_token=current_raw_refresh_token,
    )

    user.password_hash = hash_password(payload.new_password)

    stmt = update(RefreshSession).where(
        RefreshSession.user_id == user.id,
        RefreshSession.revoked_at.is_(None),
    )
    if not payload.revoke_current_session and current_session_id is not None:
        stmt = stmt.where(RefreshSession.id != current_session_id)

    result = db.execute(stmt.values(revoked_at=now))
    db.commit()

    revoked_current = bool(payload.revoke_current_session and current_session_id is not None)
    preserved = bool(not payload.revoke_current_session and current_session_id is not None)

    return (
        ChangePasswordResponse(
            message="Password updated successfully.",
            revoked_sessions_count=int(result.rowcount or 0),
            current_session_preserved=preserved,
        ),
        revoked_current,
    )


def list_active_sessions(
    db: Session,
    *,
    user: User,
    current_raw_refresh_token: Optional[str] = None,
) -> SessionListResponse:
    now = _utc_now_naive()
    current_session_id = _resolve_current_session_id(
        db,
        user_id=user.id,
        raw_refresh_token=current_raw_refresh_token,
    )

    sessions = db.scalars(
        select(RefreshSession)
        .where(
            RefreshSession.user_id == user.id,
            RefreshSession.revoked_at.is_(None),
            RefreshSession.expires_at > now,
        )
        .order_by(RefreshSession.created_at.desc(), RefreshSession.id.desc())
    ).all()

    return SessionListResponse(
        sessions=[
            ActiveSessionOut(
                id=s.id,
                created_at=s.created_at,
                expires_at=s.expires_at,
                last_used_at=s.last_used_at,
                is_current=(s.id == current_session_id),
            )
            for s in sessions
        ]
    )


def revoke_session_by_id(
    db: Session,
    *,
    user: User,
    session_id: int,
    current_raw_refresh_token: Optional[str] = None,
) -> bool:
    session = db.scalar(
        select(RefreshSession).where(
            RefreshSession.id == session_id,
            RefreshSession.user_id == user.id,
        )
    )
    if session is None:
        raise ResourceNotFoundError(message="Session not found.")

    current_session_id = _resolve_current_session_id(
        db,
        user_id=user.id,
        raw_refresh_token=current_raw_refresh_token,
    )
    is_current = bool(current_session_id is not None and session.id == current_session_id)

    if session.revoked_at is None:
        session.revoked_at = _utc_now_naive()
        db.commit()

    return is_current
