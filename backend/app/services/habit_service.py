from datetime import date, timedelta
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.datetime_utils import get_user_today
from app.core.exceptions import AppException, ResourceNotFoundError
from app.models.goal import Goal
from app.models.habit import Habit, HabitLog
from app.models.user import User
from app.schemas.habit import (
    HabitCreate,
    HabitLogResult,
    HabitLogUpsert,
    HabitOut,
    HabitUpdate,
)
from app.services import garden_service


def _get_user_habit(db: Session, user_id: int, habit_id: int) -> Habit:
    habit = db.scalar(
        select(Habit).where(Habit.id == habit_id, Habit.user_id == user_id)
    )
    if habit is None:
        raise ResourceNotFoundError(message="Habit not found.")
    return habit


def _validate_goal_association(
    db: Session, user_id: int, goal_id: Optional[int]
) -> None:
    if goal_id is None:
        return
    goal = db.scalar(select(Goal).where(Goal.id == goal_id, Goal.user_id == user_id))
    if goal is None:
        raise AppException(
            code="INVALID_GOAL_ASSOCIATION",
            message="Goal not found.",
            status_code=422,
        )


def _to_habit_out(
    habit: Habit,
    target_date: date,
    logs_by_date: dict[date, HabitLog],
    total_completions: int,
) -> HabitOut:
    today_log = logs_by_date.get(target_date)
    last_7_days = [
        bool(logs_by_date.get(target_date - timedelta(days=offset)) and logs_by_date[target_date - timedelta(days=offset)].is_completed)
        for offset in range(6, -1, -1)
    ]
    return HabitOut(
        id=habit.id,
        goal_id=habit.goal_id,
        title=habit.title,
        description=habit.description,
        frequency_type=habit.frequency_type,
        custom_days=habit.custom_days,
        target_per_day=habit.target_per_day,
        icon=habit.icon,
        color=habit.color,
        is_archived=habit.is_archived,
        created_at=habit.created_at,
        updated_at=habit.updated_at,
        completed_on_date=bool(today_log and today_log.is_completed),
        completed_count_on_date=today_log.completed_count if today_log else 0,
        last_7_days=last_7_days,
        total_completions=total_completions,
    )


def list_habits(
    db: Session,
    *,
    user: User,
    target_date: Optional[date] = None,
    include_archived: bool = False,
) -> list[HabitOut]:
    resolved_date = target_date or get_user_today(user)
    start_7d = resolved_date - timedelta(days=6)

    stmt = select(Habit).where(Habit.user_id == user.id)
    if not include_archived:
        stmt = stmt.where(Habit.is_archived.is_(False))
    stmt = stmt.order_by(Habit.created_at.asc(), Habit.id.asc())

    habits = db.scalars(stmt).all()
    if not habits:
        return []

    habit_ids = [h.id for h in habits]

    recent_logs = db.scalars(
        select(HabitLog).where(
            HabitLog.user_id == user.id,
            HabitLog.habit_id.in_(habit_ids),
            HabitLog.log_date >= start_7d,
            HabitLog.log_date <= resolved_date,
        )
    ).all()

    logs_map: dict[int, dict[date, HabitLog]] = {hid: {} for hid in habit_ids}
    for log in recent_logs:
        logs_map[log.habit_id][log.log_date] = log

    totals_rows = db.execute(
        select(HabitLog.habit_id, func.count(HabitLog.id))
        .where(
            HabitLog.user_id == user.id,
            HabitLog.habit_id.in_(habit_ids),
            HabitLog.is_completed.is_(True),
        )
        .group_by(HabitLog.habit_id)
    ).all()
    totals_map = {row[0]: int(row[1]) for row in totals_rows}

    return [
        _to_habit_out(
            habit,
            resolved_date,
            logs_map[habit.id],
            totals_map.get(habit.id, 0),
        )
        for habit in habits
    ]


def create_habit(db: Session, *, user: User, payload: HabitCreate) -> HabitOut:
    _validate_goal_association(db, user.id, payload.goal_id)
    habit = Habit(
        user_id=user.id,
        goal_id=payload.goal_id,
        title=payload.title,
        description=payload.description,
        frequency_type=payload.frequency_type,
        custom_days=payload.custom_days,
        target_per_day=payload.target_per_day,
        icon=payload.icon,
        color=payload.color,
    )
    db.add(habit)
    db.commit()
    db.refresh(habit)
    return _to_habit_out(habit, get_user_today(user), {}, 0)


def update_habit(
    db: Session,
    *,
    user: User,
    habit_id: int,
    payload: HabitUpdate,
) -> HabitOut:
    habit = _get_user_habit(db, user.id, habit_id)
    updates = payload.model_dump(exclude_unset=True)

    if "goal_id" in updates:
        _validate_goal_association(db, user.id, updates["goal_id"])

    next_freq = updates.get("frequency_type", habit.frequency_type)
    next_days = updates.get("custom_days", habit.custom_days)
    if next_freq == "custom":
        if not next_days:
            raise AppException(
                code="VALIDATION_ERROR",
                message="custom_days is required when frequency_type is 'custom'.",
                status_code=422,
            )
    else:
        updates["custom_days"] = None

    for field, value in updates.items():
        setattr(habit, field, value)

    db.commit()
    db.refresh(habit)

    today = get_user_today(user)
    start_7d = today - timedelta(days=6)
    recent_logs = db.scalars(
        select(HabitLog).where(
            HabitLog.user_id == user.id,
            HabitLog.habit_id == habit.id,
            HabitLog.log_date >= start_7d,
            HabitLog.log_date <= today,
        )
    ).all()
    total = (
        db.scalar(
            select(func.count(HabitLog.id)).where(
                HabitLog.user_id == user.id,
                HabitLog.habit_id == habit.id,
                HabitLog.is_completed.is_(True),
            )
        )
        or 0
    )
    return _to_habit_out(habit, today, {l.log_date: l for l in recent_logs}, int(total))


def delete_habit(db: Session, *, user: User, habit_id: int) -> None:
    habit = _get_user_habit(db, user.id, habit_id)
    db.delete(habit)
    db.commit()


def upsert_habit_log(
    db: Session,
    *,
    user: User,
    habit_id: int,
    payload: HabitLogUpsert,
) -> HabitLogResult:
    habit = _get_user_habit(db, user.id, habit_id)
    log_date = payload.date or get_user_today(user)

    if payload.completed_count is not None:
        final_count = payload.completed_count
        final_completed = final_count >= habit.target_per_day
    else:
        assert payload.is_completed is not None
        final_completed = payload.is_completed
        final_count = habit.target_per_day if final_completed else 0

    existing = db.scalar(
        select(HabitLog).where(
            HabitLog.habit_id == habit.id,
            HabitLog.user_id == user.id,
            HabitLog.log_date == log_date,
        )
    )
    was_completed = bool(existing and existing.is_completed)

    if existing is None:
        log = HabitLog(
            habit_id=habit.id,
            user_id=user.id,
            log_date=log_date,
            completed_count=final_count,
            is_completed=final_completed,
        )
        try:
            with db.begin_nested():
                db.add(log)
                db.flush()
        except IntegrityError:
            existing = db.scalar(
                select(HabitLog).where(
                    HabitLog.habit_id == habit.id,
                    HabitLog.user_id == user.id,
                    HabitLog.log_date == log_date,
                )
            )
            if existing is None:
                raise
            was_completed = bool(existing.is_completed)
            existing.completed_count = final_count
            existing.is_completed = final_completed
            db.flush()
    else:
        existing.completed_count = final_count
        existing.is_completed = final_completed
        db.flush()

    newly_completed = (not was_completed) and final_completed
    reward_key = f"habit_log:{habit.id}:{log_date.isoformat()}" if final_completed else None
    garden_award = None

    if newly_completed and reward_key is not None:
        try:
            garden_award = garden_service.award_points(
                db,
                user_id=user.id,
                source_type="habit",
                source_id=habit.id,
                event_key=reward_key,
                points=garden_service.REWARD_POINTS["habit_log"],
                description=f"Tended '{habit.title}'",
            )
            db.commit()
        except Exception:
            db.rollback()
            raise
    else:
        db.commit()

    return HabitLogResult(
        habit_id=habit.id,
        date=log_date,
        completed_count=final_count,
        target_per_day=habit.target_per_day,
        is_completed=final_completed,
        newly_completed=newly_completed,
        reward_event_key=reward_key,
        garden_award=garden_award,
    )
