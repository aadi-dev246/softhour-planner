from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.schemas.habit import (
    HabitCreate,
    HabitLogResult,
    HabitLogUpsert,
    HabitOut,
    HabitUpdate,
)
from app.services import habit_service

router = APIRouter(prefix="/habits", tags=["Habits"])


@router.get(
    "",
    response_model=list[HabitOut],
    summary="List habits with completion status for a local date and 7-day history",
)
def list_habits(
    date_param: Optional[date] = Query(default=None, alias="date"),
    include_archived: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[HabitOut]:
    return habit_service.list_habits(
        db,
        user=current_user,
        target_date=date_param,
        include_archived=include_archived,
    )


@router.post(
    "",
    response_model=HabitOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new habit",
)
def create_habit(
    payload: HabitCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HabitOut:
    return habit_service.create_habit(db, user=current_user, payload=payload)


@router.patch(
    "/{habit_id}",
    response_model=HabitOut,
    summary="Update or archive a habit",
)
def update_habit(
    habit_id: int,
    payload: HabitUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HabitOut:
    return habit_service.update_habit(
        db,
        user=current_user,
        habit_id=habit_id,
        payload=payload,
    )


@router.delete(
    "/{habit_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a habit",
)
def delete_habit(
    habit_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    habit_service.delete_habit(db, user=current_user, habit_id=habit_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put(
    "/{habit_id}/log",
    response_model=HabitLogResult,
    summary="Idempotently set a habit's completion log for a local date",
)
def upsert_habit_log(
    habit_id: int,
    payload: HabitLogUpsert,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HabitLogResult:
    return habit_service.upsert_habit_log(
        db,
        user=current_user,
        habit_id=habit_id,
        payload=payload,
    )
