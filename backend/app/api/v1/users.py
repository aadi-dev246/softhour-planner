from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.auth import UserOut, UserPreferenceOut
from app.schemas.user import UserPreferencesUpdate, UserProfileUpdate
from app.services import user_service

router = APIRouter(prefix="/users", tags=["Users"])


@router.get(
    "/me",
    response_model=UserOut,
    summary="Get current user profile and preferences",
)
def get_me(current_user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(current_user)


@router.patch(
    "/me",
    response_model=UserOut,
    summary="Update current user profile",
)
def update_me(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    updated = user_service.update_user_profile(db, user=current_user, payload=payload)
    return UserOut.model_validate(updated)


@router.patch(
    "/me/preferences",
    response_model=UserPreferenceOut,
    summary="Update current user preferences",
)
def update_my_preferences(
    payload: UserPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserPreferenceOut:
    updated = user_service.update_user_preferences(db, user=current_user, payload=payload)
    return UserPreferenceOut.model_validate(updated)
