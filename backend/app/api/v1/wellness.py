from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.core.exceptions import AppException
from app.models.user import User
from app.schemas.wellness import (
    BreathingHistoryResponse,
    BreathingSessionCreate,
    BreathingSessionOut,
    MoodEntryOut,
    MoodUpsertRequest,
    SleepHistoryResponse,
    SleepLogCreate,
    SleepLogOut,
    SleepLogUpdate,
    SleepSummaryOut,
    WaterDailyResponse,
    WaterLogCreate,
    WaterLogOut,
    WaterLogUpdate,
    WaterMigrationRequest,
    WaterMigrationResponse,
    WellnessSummaryOut,
)
from app.services import wellness_service

router = APIRouter(prefix="/wellness", tags=["Wellness"])


# --- Water Intake ---


@router.get(
    "/water",
    response_model=WaterDailyResponse,
    summary="Get daily water intake entries and total",
)
def get_water(
    date_param: Optional[date] = Query(default=None, alias="date"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WaterDailyResponse:
    return wellness_service.get_daily_water(db, user=current_user, target_date=date_param)


@router.post(
    "/water",
    response_model=WaterLogOut,
    status_code=status.HTTP_201_CREATED,
    summary="Log a water intake entry",
)
def add_water(
    payload: WaterLogCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WaterLogOut:
    return wellness_service.add_water_entry(db, user=current_user, payload=payload)


@router.patch(
    "/water/{entry_id}",
    response_model=WaterLogOut,
    summary="Update a water intake entry",
)
def update_water(
    entry_id: int,
    payload: WaterLogUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WaterLogOut:
    return wellness_service.update_water_entry(
        db, user=current_user, entry_id=entry_id, payload=payload
    )


@router.delete(
    "/water/{entry_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a water intake entry",
)
def delete_water(
    entry_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    wellness_service.delete_water_entry(db, user=current_user, entry_id=entry_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/water/migrate",
    response_model=WaterMigrationResponse,
    summary="Idempotently migrate localStorage water records to persistent storage",
)
def migrate_water(
    payload: WaterMigrationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WaterMigrationResponse:
    return wellness_service.migrate_local_water(db, user=current_user, payload=payload)


# --- Daily Mood Journal ---


@router.get(
    "/moods",
    response_model=list[MoodEntryOut],
    summary="List private mood entries in a local date range",
)
def list_moods(
    start: date = Query(...),
    end: date = Query(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MoodEntryOut]:
    return wellness_service.list_mood_entries(
        db, user=current_user, start_date=start, end_date=end
    )


@router.put(
    "/moods/{log_date}",
    response_model=MoodEntryOut,
    summary="Create or update the single mood entry for a local date",
)
def upsert_mood(
    log_date: date,
    payload: MoodUpsertRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MoodEntryOut:
    return wellness_service.upsert_mood_entry(
        db, user=current_user, log_date=log_date, payload=payload
    )


@router.delete(
    "/moods/{log_date}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete the mood entry for a local date",
)
def delete_mood(
    log_date: date,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    wellness_service.delete_mood_entry(db, user=current_user, log_date=log_date)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Mindfulness & Breathing ---


@router.get(
    "/breathing",
    response_model=BreathingHistoryResponse,
    summary="List completed breathing sessions and total mindfulness minutes",
)
def list_breathing(
    start: date = Query(...),
    end: date = Query(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BreathingHistoryResponse:
    return wellness_service.list_breathing_sessions(
        db, user=current_user, start_date=start, end_date=end
    )


@router.post(
    "/breathing",
    response_model=BreathingSessionOut,
    status_code=status.HTTP_201_CREATED,
    summary="Record a completed guided breathing session",
)
def create_breathing(
    payload: BreathingSessionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BreathingSessionOut:
    return wellness_service.create_breathing_session(
        db, user=current_user, payload=payload
    )


@router.delete(
    "/breathing/{session_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a breathing session",
)
def delete_breathing(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    wellness_service.delete_breathing_session(
        db, user=current_user, session_id=session_id
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Unified Summary ---


@router.get(
    "/summary",
    response_model=WellnessSummaryOut,
    summary="Get unified wellness summary and historical trends",
)
def get_wellness_summary(
    date_param: Optional[date] = Query(default=None, alias="date"),
    days: int = Query(default=7),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WellnessSummaryOut:
    if days not in (7, 30):
        raise AppException(
            code="VALIDATION_ERROR",
            message="days must be 7 or 30.",
            status_code=422,
        )
    return wellness_service.get_wellness_summary(
        db, user=current_user, target_date=date_param, days=days
    )


# --- Sleep Tracking ---


@router.get(
    "/sleep",
    response_model=SleepHistoryResponse,
    summary="List sleep logs and weekly trend for a date range",
)
def list_sleep(
    start: Optional[date] = Query(default=None),
    end: Optional[date] = Query(default=None),
    days: int = Query(default=7, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SleepHistoryResponse:
    return wellness_service.list_sleep_logs(
        db, user=current_user, start_date=start, end_date=end, days=days
    )


@router.get(
    "/sleep/summary",
    response_model=SleepSummaryOut,
    summary="Get sleep summary and trend for 7 or 30 days",
)
def get_sleep_summary(
    date_param: Optional[date] = Query(default=None, alias="date"),
    days: int = Query(default=7),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SleepSummaryOut:
    if days not in (7, 30):
        raise AppException(
            code="VALIDATION_ERROR",
            message="days must be 7 or 30.",
            status_code=422,
        )
    return wellness_service.get_sleep_summary(
        db, user=current_user, target_date=date_param, days=days
    )


@router.post(
    "/sleep",
    response_model=SleepLogOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a sleep log for a sleep date",
)
def create_sleep(
    payload: SleepLogCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SleepLogOut:
    return wellness_service.create_sleep_log(
        db, user=current_user, payload=payload
    )


@router.patch(
    "/sleep/{sleep_id}",
    response_model=SleepLogOut,
    summary="Update a sleep log",
)
def update_sleep(
    sleep_id: int,
    payload: SleepLogUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SleepLogOut:
    return wellness_service.update_sleep_log(
        db, user=current_user, sleep_id=sleep_id, payload=payload
    )


@router.delete(
    "/sleep/{sleep_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a sleep log",
)
def delete_sleep(
    sleep_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    wellness_service.delete_sleep_log(
        db, user=current_user, sleep_id=sleep_id
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
