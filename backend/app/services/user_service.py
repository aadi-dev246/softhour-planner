from sqlalchemy import exists, select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ConflictError
from app.models.budget import BudgetTransaction, MonthlyBudget, SavingsGoal
from app.models.user import User, UserPreference
from app.schemas.user import UserPreferencesUpdate, UserProfileUpdate


def get_user_with_preferences(db: Session, user_id: int) -> User:
    user = db.scalar(
        select(User)
        .options(joinedload(User.preferences))
        .where(User.id == user_id)
    )
    assert user is not None
    return user


def update_user_profile(
    db: Session,
    *,
    user: User,
    payload: UserProfileUpdate,
) -> User:
    updates = payload.model_dump(exclude_unset=True)
    if "display_name" in updates and updates["display_name"] is not None:
        user.display_name = updates["display_name"]
    if "avatar_key" in updates and updates["avatar_key"] is not None:
        user.avatar_key = updates["avatar_key"]

    db.add(user)
    db.commit()
    return get_user_with_preferences(db, user.id)


def update_user_preferences(
    db: Session,
    *,
    user: User,
    payload: UserPreferencesUpdate,
) -> UserPreference:
    prefs = db.scalar(
        select(UserPreference)
        .where(UserPreference.user_id == user.id)
        .with_for_update()
    )
    if prefs is None:
        prefs = UserPreference(user_id=user.id)
        db.add(prefs)
        db.flush()

    updates = payload.model_dump(exclude_unset=True)
    if (
        "preferred_currency" in updates
        and updates["preferred_currency"] is not None
        and updates["preferred_currency"] != prefs.preferred_currency
    ):
        has_budget_records = bool(
            db.scalar(
                select(
                    exists().where(BudgetTransaction.user_id == user.id)
                    | exists().where(MonthlyBudget.user_id == user.id)
                    | exists().where(SavingsGoal.user_id == user.id)
                )
            )
        )
        if has_budget_records:
            raise ConflictError(
                message=(
                    "Preferred currency cannot be changed while existing transactions, "
                    "monthly budgets, or savings goals are recorded."
                ),
                details={"code": "CURRENCY_CHANGE_BLOCKED"},
            )

    for field, value in updates.items():
        if value is not None:
            setattr(prefs, field, value)

    db.commit()
    db.refresh(prefs)
    return prefs
