from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import UnauthorizedError
from app.core.security import decode_token
from app.db.session import get_db
from app.models.user import User

_bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve and validate the authenticated active user from a Bearer access token."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError(
            code="UNAUTHORIZED",
            message="Authentication credentials were not provided.",
        )

    payload = decode_token(credentials.credentials, expected_type="access")
    try:
        user_id = int(payload["sub"])
    except (TypeError, ValueError) as exc:
        raise UnauthorizedError(code="INVALID_TOKEN", message="Invalid authentication token.") from exc

    user = db.scalar(
        select(User)
        .options(joinedload(User.preferences))
        .where(User.id == user_id)
    )
    if user is None or not user.is_active:
        raise UnauthorizedError(code="UNAUTHORIZED", message="User account is unavailable.")

    return user
