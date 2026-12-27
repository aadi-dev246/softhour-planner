from datetime import date, datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.datetime_utils import get_user_today, get_user_zoneinfo, to_utc_naive, utc_now_naive
from app.core.exceptions import AppException, ConflictError, ResourceNotFoundError
from app.models.user import User
from app.models.wellness import BreathingSession, MoodEntry, SleepLog, WaterLog
from app.schemas.wellness import (
    MOOD_SCORE_MAP,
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
    SleepTrendPoint,
    WaterDailyResponse,
    WaterLogCreate,
    WaterLogOut,
    WaterLogUpdate,
    WaterMigrationRequest,
    WaterMigrationResponse,
    WellnessMindfulnessPoint,
    WellnessMoodTrendPoint,
    WellnessSummaryOut,
    WellnessWaterHistoryPoint,
)


def _get_user_water_entry(db: Session, user_id: int, entry_id: int) -> WaterLog:
    entry = db.scalar(
        select(WaterLog).where(WaterLog.id == entry_id, WaterLog.user_id == user_id)
    )
    if entry is None:
        raise ResourceNotFoundError(message="Water log entry not found.")
    return entry


def get_daily_water(
    db: Session,
    *,
    user: User,
    target_date: Optional[date] = None,
) -> WaterDailyResponse:
    resolved_date = target_date or get_user_today(user)
    goal_ml = user.preferences.daily_water_goal_ml if user.preferences else 2000

    entries = db.scalars(
        select(WaterLog)
        .where(WaterLog.user_id == user.id, WaterLog.log_date == resolved_date)
        .order_by(WaterLog.logged_at.desc(), WaterLog.id.desc())
    ).all()
    total_ml = sum(e.amount_ml for e in entries)

    return WaterDailyResponse(
        date=resolved_date,
        daily_goal_ml=goal_ml,
        total_ml=total_ml,
        entries=[WaterLogOut.model_validate(e) for e in entries],
    )


def add_water_entry(
    db: Session,
    *,
    user: User,
    payload: WaterLogCreate,
) -> WaterLogOut:
    resolved_date = payload.date or get_user_today(user)
    entry = WaterLog(
        user_id=user.id,
        log_date=resolved_date,
        amount_ml=payload.amount_ml,
        logged_at=utc_now_naive(),
        note=payload.note,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return WaterLogOut.model_validate(entry)


def update_water_entry(
    db: Session,
    *,
    user: User,
    entry_id: int,
    payload: WaterLogUpdate,
) -> WaterLogOut:
    entry = _get_user_water_entry(db, user.id, entry_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "amount_ml" and value is None:
            continue
        setattr(entry, field, value)

    db.commit()
    db.refresh(entry)
    return WaterLogOut.model_validate(entry)


def delete_water_entry(db: Session, *, user: User, entry_id: int) -> None:
    entry = _get_user_water_entry(db, user.id, entry_id)
    db.delete(entry)
    db.commit()


def migrate_local_water(
    db: Session,
    *,
    user: User,
    payload: WaterMigrationRequest,
) -> WaterMigrationResponse:
    migrated_dates: list[date] = []
    already_migrated_dates: list[date] = []
    entries_created = 0
    now = utc_now_naive()

    for item in payload.items:
        migration_key = f"local_water:{item.date.isoformat()}"
        entry = WaterLog(
            user_id=user.id,
            log_date=item.date,
            amount_ml=item.amount_ml,
            logged_at=now,
            note="Migrated from local tracker",
            migration_key=migration_key,
        )
        try:
            with db.begin_nested():
                db.add(entry)
                db.flush()
            migrated_dates.append(item.date)
            entries_created += 1
        except IntegrityError:
            already_migrated_dates.append(item.date)

    db.commit()
    return WaterMigrationResponse(
        migrated_dates=migrated_dates,
        already_migrated_dates=already_migrated_dates,
        entries_created=entries_created,
    )


def list_mood_entries(
    db: Session,
    *,
    user: User,
    start_date: date,
    end_date: date,
) -> list[MoodEntryOut]:
    if end_date < start_date:
        raise AppException(
            code="INVALID_DATE_RANGE",
            message="end date must be on or after start date.",
            status_code=422,
        )
    rows = db.scalars(
        select(MoodEntry)
        .where(
            MoodEntry.user_id == user.id,
            MoodEntry.log_date >= start_date,
            MoodEntry.log_date <= end_date,
        )
        .order_by(MoodEntry.log_date.asc())
    ).all()
    return [MoodEntryOut.model_validate(r) for r in rows]


def upsert_mood_entry(
    db: Session,
    *,
    user: User,
    log_date: date,
    payload: MoodUpsertRequest,
) -> MoodEntryOut:
    existing = db.scalar(
        select(MoodEntry).where(
            MoodEntry.user_id == user.id,
            MoodEntry.log_date == log_date,
        )
    )
    if existing is None:
        entry = MoodEntry(
            user_id=user.id,
            log_date=log_date,
            mood_level=payload.mood_level,
            emotion_tags=payload.emotion_tags,
            journal_note=payload.journal_note,
        )
        try:
            with db.begin_nested():
                db.add(entry)
                db.flush()
            existing = entry
        except IntegrityError:
            existing = db.scalar(
                select(MoodEntry).where(
                    MoodEntry.user_id == user.id,
                    MoodEntry.log_date == log_date,
                )
            )
            assert existing is not None
            existing.mood_level = payload.mood_level
            existing.emotion_tags = payload.emotion_tags
            existing.journal_note = payload.journal_note
    else:
        existing.mood_level = payload.mood_level
        existing.emotion_tags = payload.emotion_tags
        existing.journal_note = payload.journal_note

    db.commit()
    db.refresh(existing)
    return MoodEntryOut.model_validate(existing)


def delete_mood_entry(db: Session, *, user: User, log_date: date) -> None:
    entry = db.scalar(
        select(MoodEntry).where(
            MoodEntry.user_id == user.id,
            MoodEntry.log_date == log_date,
        )
    )
    if entry is None:
        raise ResourceNotFoundError(message="Mood entry not found.")
    db.delete(entry)
    db.commit()


def list_breathing_sessions(
    db: Session,
    *,
    user: User,
    start_date: date,
    end_date: date,
) -> BreathingHistoryResponse:
    if end_date < start_date:
        raise AppException(
            code="INVALID_DATE_RANGE",
            message="end date must be on or after start date.",
            status_code=422,
        )
    sessions = db.scalars(
        select(BreathingSession)
        .where(
            BreathingSession.user_id == user.id,
            BreathingSession.local_date >= start_date,
            BreathingSession.local_date <= end_date,
        )
        .order_by(BreathingSession.completed_at.desc(), BreathingSession.id.desc())
    ).all()
    total_seconds = sum(s.duration_seconds for s in sessions)
    return BreathingHistoryResponse(
        total_minutes=round(total_seconds / 60),
        session_count=len(sessions),
        sessions=[BreathingSessionOut.model_validate(s) for s in sessions],
    )


def create_breathing_session(
    db: Session,
    *,
    user: User,
    payload: BreathingSessionCreate,
) -> BreathingSessionOut:
    now = utc_now_naive()
    local_date = get_user_today(user)
    session_row = BreathingSession(
        user_id=user.id,
        pattern=payload.pattern,
        duration_seconds=payload.duration_seconds,
        local_date=local_date,
        completed_at=now,
    )
    db.add(session_row)
    db.commit()
    db.refresh(session_row)
    return BreathingSessionOut.model_validate(session_row)


def delete_breathing_session(db: Session, *, user: User, session_id: int) -> None:
    session_row = db.scalar(
        select(BreathingSession).where(
            BreathingSession.id == session_id,
            BreathingSession.user_id == user.id,
        )
    )
    if session_row is None:
        raise ResourceNotFoundError(message="Breathing session not found.")
    db.delete(session_row)
    db.commit()


def get_wellness_summary(
    db: Session,
    *,
    user: User,
    target_date: Optional[date] = None,
    days: int = 7,
) -> WellnessSummaryOut:
    resolved_date = target_date or get_user_today(user)
    tz_name = user.preferences.timezone if user.preferences and user.preferences.timezone else "UTC"
    water_goal_ml = user.preferences.daily_water_goal_ml if user.preferences else 2000
    start_date = resolved_date - timedelta(days=days - 1)

    water_rows = db.execute(
        select(WaterLog.log_date, func.sum(WaterLog.amount_ml))
        .where(
            WaterLog.user_id == user.id,
            WaterLog.log_date >= start_date,
            WaterLog.log_date <= resolved_date,
        )
        .group_by(WaterLog.log_date)
    ).all()
    water_by_date = {row[0]: int(row[1] or 0) for row in water_rows}

    mood_rows = db.scalars(
        select(MoodEntry).where(
            MoodEntry.user_id == user.id,
            MoodEntry.log_date >= start_date,
            MoodEntry.log_date <= resolved_date,
        )
    ).all()
    mood_by_date = {m.log_date: m for m in mood_rows}

    breath_rows = db.execute(
        select(BreathingSession.local_date, func.sum(BreathingSession.duration_seconds))
        .where(
            BreathingSession.user_id == user.id,
            BreathingSession.local_date >= start_date,
            BreathingSession.local_date <= resolved_date,
        )
        .group_by(BreathingSession.local_date)
    ).all()
    breath_by_date = {row[0]: round(int(row[1] or 0) / 60) for row in breath_rows}

    water_history: list[WellnessWaterHistoryPoint] = []
    mood_trend: list[WellnessMoodTrendPoint] = []
    mindfulness_history: list[WellnessMindfulnessPoint] = []

    for offset in range(days - 1, -1, -1):
        d = resolved_date - timedelta(days=offset)
        day_label = d.strftime("%a") if days <= 7 else d.strftime("%m/%d")
        mood_obj = mood_by_date.get(d)

        water_history.append(
            WellnessWaterHistoryPoint(
                date=d,
                day=day_label,
                total_ml=water_by_date.get(d, 0),
            )
        )
        mood_trend.append(
            WellnessMoodTrendPoint(
                date=d,
                day=day_label,
                mood_level=mood_obj.mood_level if mood_obj else None,
                mood_score=MOOD_SCORE_MAP.get(mood_obj.mood_level) if mood_obj else None,
            )
        )
        mindfulness_history.append(
            WellnessMindfulnessPoint(
                date=d,
                day=day_label,
                minutes=breath_by_date.get(d, 0),
            )
        )

    today_mood = mood_by_date.get(resolved_date)

    return WellnessSummaryOut(
        date=resolved_date,
        timezone=tz_name,
        daily_water_goal_ml=water_goal_ml,
        today_water_ml=water_by_date.get(resolved_date, 0),
        today_mood=MoodEntryOut.model_validate(today_mood) if today_mood else None,
        today_mindfulness_minutes=breath_by_date.get(resolved_date, 0),
        water_history=water_history,
        mood_trend=mood_trend,
        mindfulness_history=mindfulness_history,
    )


# --- Sleep Tracking ---


def _get_user_sleep_log(db: Session, user_id: int, sleep_id: int) -> SleepLog:
    entry = db.scalar(
        select(SleepLog).where(SleepLog.id == sleep_id, SleepLog.user_id == user_id)
    )
    if entry is None:
        raise ResourceNotFoundError(message="Sleep log not found.")
    return entry


def _compute_sleep_duration(bedtime_utc: datetime, wake_utc: datetime) -> int:
    if wake_utc <= bedtime_utc:
        raise AppException(
            code="INVALID_SLEEP_WINDOW",
            message="Wake-up time must be after bedtime.",
            status_code=422,
        )
    duration_minutes = round((wake_utc - bedtime_utc).total_seconds() / 60)
    if duration_minutes < 1 or duration_minutes > 1440:
        raise AppException(
            code="INVALID_SLEEP_DURATION",
            message="Sleep duration must be between 1 minute and 24 hours.",
            status_code=422,
        )
    return duration_minutes


def _derive_sleep_date(wake_utc: datetime, user_tz: ZoneInfo) -> date:
    return wake_utc.replace(tzinfo=timezone.utc).astimezone(user_tz).date()


def _build_sleep_metrics(
    logs: list[SleepLog],
    *,
    start_date: date,
    end_date: date,
) -> tuple[Optional[int], Optional[float], list[SleepTrendPoint]]:
    by_date = {entry.sleep_date: entry for entry in logs}
    total_days = (end_date - start_date).days + 1
    trend: list[SleepTrendPoint] = []
    for offset in range(total_days):
        d = start_date + timedelta(days=offset)
        day_label = d.strftime("%a") if total_days <= 7 else d.strftime("%m/%d")
        entry = by_date.get(d)
        trend.append(
            SleepTrendPoint(
                date=d,
                day=day_label,
                duration_minutes=entry.duration_minutes if entry else None,
                quality_rating=entry.quality_rating if entry else None,
            )
        )

    avg_duration = (
        round(sum(e.duration_minutes for e in logs) / len(logs)) if logs else None
    )
    rated = [e.quality_rating for e in logs if e.quality_rating is not None]
    avg_quality = round(sum(rated) / len(rated), 1) if rated else None
    return avg_duration, avg_quality, trend


def list_sleep_logs(
    db: Session,
    *,
    user: User,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    days: int = 7,
) -> SleepHistoryResponse:
    resolved_end = end_date or get_user_today(user)
    resolved_start = start_date or (resolved_end - timedelta(days=days - 1))
    if resolved_start > resolved_end:
        raise AppException(
            code="INVALID_DATE_RANGE",
            message="start date must be on or before end date.",
            status_code=422,
        )
    if (resolved_end - resolved_start).days > 90:
        raise AppException(
            code="INVALID_DATE_RANGE",
            message="Date range cannot exceed 90 days.",
            status_code=422,
        )

    logs = db.scalars(
        select(SleepLog)
        .where(
            SleepLog.user_id == user.id,
            SleepLog.sleep_date >= resolved_start,
            SleepLog.sleep_date <= resolved_end,
        )
        .order_by(SleepLog.sleep_date.desc(), SleepLog.id.desc())
    ).all()

    avg_duration, avg_quality, trend = _build_sleep_metrics(
        logs, start_date=resolved_start, end_date=resolved_end
    )
    return SleepHistoryResponse(
        start_date=resolved_start,
        end_date=resolved_end,
        logged_nights=len(logs),
        average_duration_minutes=avg_duration,
        average_quality_rating=avg_quality,
        logs=[SleepLogOut.model_validate(entry) for entry in logs],
        trend=trend,
    )


def get_sleep_summary(
    db: Session,
    *,
    user: User,
    target_date: Optional[date] = None,
    days: int = 7,
) -> SleepSummaryOut:
    resolved_date = target_date or get_user_today(user)
    start_date = resolved_date - timedelta(days=days - 1)
    logs = db.scalars(
        select(SleepLog)
        .where(
            SleepLog.user_id == user.id,
            SleepLog.sleep_date >= start_date,
            SleepLog.sleep_date <= resolved_date,
        )
        .order_by(SleepLog.sleep_date.desc(), SleepLog.id.desc())
    ).all()

    avg_duration, avg_quality, trend = _build_sleep_metrics(
        logs, start_date=start_date, end_date=resolved_date
    )
    return SleepSummaryOut(
        date=resolved_date,
        days=days,
        logged_nights=len(logs),
        average_duration_minutes=avg_duration,
        average_quality_rating=avg_quality,
        latest_log=SleepLogOut.model_validate(logs[0]) if logs else None,
        trend=trend,
    )


def create_sleep_log(
    db: Session,
    *,
    user: User,
    payload: SleepLogCreate,
) -> SleepLogOut:
    user_tz = get_user_zoneinfo(user)
    bedtime_utc = to_utc_naive(payload.bedtime_at, user_tz)
    wake_utc = to_utc_naive(payload.wake_at, user_tz)
    duration_minutes = _compute_sleep_duration(bedtime_utc, wake_utc)
    resolved_date = payload.sleep_date or _derive_sleep_date(wake_utc, user_tz)

    existing = db.scalar(
        select(SleepLog).where(
            SleepLog.user_id == user.id,
            SleepLog.sleep_date == resolved_date,
        )
    )
    if existing is not None:
        raise ConflictError(message="A sleep log already exists for this date.")

    entry = SleepLog(
        user_id=user.id,
        sleep_date=resolved_date,
        bedtime_at=bedtime_utc,
        wake_at=wake_utc,
        duration_minutes=duration_minutes,
        quality_rating=payload.quality_rating,
    )
    db.add(entry)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ConflictError(message="A sleep log already exists for this date.")
    db.refresh(entry)
    return SleepLogOut.model_validate(entry)


def update_sleep_log(
    db: Session,
    *,
    user: User,
    sleep_id: int,
    payload: SleepLogUpdate,
) -> SleepLogOut:
    entry = _get_user_sleep_log(db, user.id, sleep_id)
    updates = payload.model_dump(exclude_unset=True)
    user_tz = get_user_zoneinfo(user)

    if "bedtime_at" in updates:
        if updates["bedtime_at"] is None:
            raise AppException(
                code="VALIDATION_ERROR",
                message="bedtime_at cannot be null.",
                status_code=422,
            )
        bedtime_utc = to_utc_naive(updates["bedtime_at"], user_tz)
    else:
        bedtime_utc = entry.bedtime_at

    if "wake_at" in updates:
        if updates["wake_at"] is None:
            raise AppException(
                code="VALIDATION_ERROR",
                message="wake_at cannot be null.",
                status_code=422,
            )
        wake_utc = to_utc_naive(updates["wake_at"], user_tz)
    else:
        wake_utc = entry.wake_at

    duration_minutes = _compute_sleep_duration(bedtime_utc, wake_utc)

    if "sleep_date" in updates:
        if updates["sleep_date"] is None:
            raise AppException(
                code="VALIDATION_ERROR",
                message="sleep_date cannot be null.",
                status_code=422,
            )
        entry.sleep_date = updates["sleep_date"]

    entry.bedtime_at = bedtime_utc
    entry.wake_at = wake_utc
    entry.duration_minutes = duration_minutes

    if "quality_rating" in updates:
        entry.quality_rating = updates["quality_rating"]

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ConflictError(message="A sleep log already exists for this date.")
    db.refresh(entry)
    return SleepLogOut.model_validate(entry)


def delete_sleep_log(db: Session, *, user: User, sleep_id: int) -> None:
    entry = _get_user_sleep_log(db, user.id, sleep_id)
    db.delete(entry)
    db.commit()
