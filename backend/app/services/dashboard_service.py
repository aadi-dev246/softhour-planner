from datetime import date, datetime, time, timedelta, timezone
from typing import Optional

from sqlalchemy import case, exists, func, select
from sqlalchemy.orm import Session

from app.core.datetime_utils import get_user_today, get_user_zoneinfo, to_utc_naive
from app.models.garden import GardenProfile
from app.models.habit import Habit, HabitLog
from app.models.task import Task
from app.models.user import User
from app.models.wellness import BreathingSession, MoodEntry, WaterLog
from app.schemas.dashboard import (
    DashboardConsistencyPoint,
    DashboardGardenSummary,
    DashboardHabitItem,
    DashboardHabitsSummary,
    DashboardSummaryOut,
    DashboardTaskItem,
    DashboardTasksSummary,
    DashboardWellnessToday,
)
from app.services.calendar_service import get_expanded_events_in_range
from app.services.garden_service import get_stage_info


def get_dashboard_summary(
    db: Session,
    *,
    user: User,
    target_date: Optional[date] = None,
) -> DashboardSummaryOut:
    resolved_date = target_date or get_user_today(user)
    user_tz = get_user_zoneinfo(user)
    prefs = user.preferences

    tz_name = prefs.timezone if prefs and prefs.timezone else "UTC"
    week_start_day = prefs.week_start_day if prefs else "monday"
    time_format = prefs.time_format if prefs else "12h"
    water_goal_ml = prefs.daily_water_goal_ml if prefs else 2000

    # 1. Tasks today (pending due today + completed today count)
    priority_order = case(
        (Task.priority == "high", 1),
        (Task.priority == "medium", 2),
        else_=3,
    )
    pending_tasks_today = db.scalars(
        select(Task)
        .where(
            Task.user_id == user.id,
            Task.status != "done",
            Task.due_date == resolved_date,
        )
        .order_by(priority_order.asc(), Task.due_time.is_(None).asc(), Task.due_time.asc(), Task.id.asc())
    ).all()

    day_start_utc = to_utc_naive(datetime.combine(resolved_date, time.min), user_tz)
    day_end_utc = to_utc_naive(datetime.combine(resolved_date, time.max), user_tz)

    completed_today_count = int(
        db.scalar(
            select(func.count(Task.id)).where(
                Task.user_id == user.id,
                Task.status == "done",
                Task.completed_at.is_not(None),
                Task.completed_at >= day_start_utc,
                Task.completed_at <= day_end_utc,
            )
        )
        or 0
    )

    tasks_summary = DashboardTasksSummary(
        items=[
            DashboardTaskItem(
                id=t.id,
                title=t.title,
                status=t.status,
                priority=t.priority,
                category=t.category,
                due_date=t.due_date,
                due_time=t.due_time,
            )
            for t in pending_tasks_today[:5]
        ],
        pending_count=len(pending_tasks_today),
        completed_today_count=completed_today_count,
    )

    # 2. Active habits today
    active_habits = db.scalars(
        select(Habit)
        .where(Habit.user_id == user.id, Habit.is_archived.is_(False))
        .order_by(Habit.created_at.asc(), Habit.id.asc())
    ).all()

    today_logs_map: dict[int, HabitLog] = {}
    if active_habits:
        logs = db.scalars(
            select(HabitLog).where(
                HabitLog.user_id == user.id,
                HabitLog.habit_id.in_([h.id for h in active_habits]),
                HabitLog.log_date == resolved_date,
            )
        ).all()
        today_logs_map = {l.habit_id: l for l in logs}

    habit_items = [
        DashboardHabitItem(
            id=h.id,
            title=h.title,
            frequency_type=h.frequency_type,
            target_per_day=h.target_per_day,
            icon=h.icon,
            color=h.color,
            completed_on_date=bool(today_logs_map.get(h.id) and today_logs_map[h.id].is_completed),
            completed_count_on_date=today_logs_map[h.id].completed_count if h.id in today_logs_map else 0,
        )
        for h in active_habits
    ]
    habits_summary = DashboardHabitsSummary(
        items=habit_items,
        completed_count=sum(1 for item in habit_items if item.completed_on_date),
        total_count=len(habit_items),
    )

    # 3. Events today (overlapping local day, including recurring occurrences & exceptions)
    events_today = get_expanded_events_in_range(
        db, user=user, start_utc=day_start_utc, end_utc=day_end_utc
    )

    # 4. Garden summary
    garden_profile = db.scalar(
        select(GardenProfile).where(GardenProfile.user_id == user.id)
    )
    total_points = garden_profile.total_points if garden_profile else 0
    stage, stage_name, next_stage_points = get_stage_info(total_points)

    # 5. 7-day consistency (ending on resolved_date)
    start_7d = resolved_date - timedelta(days=6)
    window_start_utc = to_utc_naive(datetime.combine(start_7d, time.min), user_tz)

    habit_counts_rows = db.execute(
        select(HabitLog.log_date, func.count(HabitLog.id))
        .where(
            HabitLog.user_id == user.id,
            HabitLog.is_completed.is_(True),
            HabitLog.log_date >= start_7d,
            HabitLog.log_date <= resolved_date,
        )
        .group_by(HabitLog.log_date)
    ).all()
    habit_counts_by_date = {row[0]: int(row[1]) for row in habit_counts_rows}

    completed_tasks_7d = db.scalars(
        select(Task.completed_at).where(
            Task.user_id == user.id,
            Task.status == "done",
            Task.completed_at.is_not(None),
            Task.completed_at >= window_start_utc,
            Task.completed_at <= day_end_utc,
        )
    ).all()
    task_counts_by_date: dict[date, int] = {}
    for completed_dt in completed_tasks_7d:
        local_day = completed_dt.replace(tzinfo=timezone.utc).astimezone(user_tz).date()
        task_counts_by_date[local_day] = task_counts_by_date.get(local_day, 0) + 1

    active_habit_denom = max(1, len(active_habits))
    consistency: list[DashboardConsistencyPoint] = []
    for offset in range(6, -1, -1):
        d = resolved_date - timedelta(days=offset)
        h_done = habit_counts_by_date.get(d, 0)
        t_done = task_counts_by_date.get(d, 0)
        if len(active_habits) > 0:
            score = min(100, round(((h_done / active_habit_denom) * 70) + min(30, t_done * 15)))
        else:
            score = min(100, t_done * 25)
        consistency.append(
            DashboardConsistencyPoint(
                date=d,
                day=d.strftime("%a"),
                habits_completed=h_done,
                tasks_completed=t_done,
                score=score,
            )
        )

    water_today_ml = int(
        db.scalar(
            select(func.sum(WaterLog.amount_ml)).where(
                WaterLog.user_id == user.id,
                WaterLog.log_date == resolved_date,
            )
        )
        or 0
    )

    has_mood_checkin = bool(
        db.scalar(
            select(
                exists().where(
                    MoodEntry.user_id == user.id,
                    MoodEntry.log_date == resolved_date,
                )
            )
        )
    )
    breath_row = db.execute(
        select(
            func.count(BreathingSession.id),
            func.coalesce(func.sum(BreathingSession.duration_seconds), 0),
        ).where(
            BreathingSession.user_id == user.id,
            BreathingSession.local_date == resolved_date,
        )
    ).one()
    breathing_sessions_today = int(breath_row[0] or 0)
    mindfulness_minutes_today = round(int(breath_row[1] or 0) / 60)

    return DashboardSummaryOut(
        date=resolved_date,
        timezone=tz_name,
        week_start_day=week_start_day,
        time_format=time_format,
        daily_water_goal_ml=water_goal_ml,
        water_today_ml=water_today_ml,
        wellness_today=DashboardWellnessToday(
            has_mood_checkin=has_mood_checkin,
            mindfulness_minutes_today=mindfulness_minutes_today,
            breathing_sessions_today=breathing_sessions_today,
        ),
        tasks_today=tasks_summary,
        habits_today=habits_summary,
        events_today=events_today,
        garden=DashboardGardenSummary(
            total_points=total_points,
            tree_stage=stage,
            stage_name=stage_name,
            next_stage_points=next_stage_points,
        ),
        weekly_consistency=consistency,
    )
