import csv
import io
import json
import tempfile
import zipfile
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any, Callable, Iterator

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.datetime_utils import ensure_utc_aware, get_user_today
from app.core.exceptions import AppException
from app.models.budget import (
    BudgetCategory,
    BudgetTransaction,
    CategoryBudget,
    MonthlyBudget,
    SavingsContribution,
    SavingsGoal,
)
from app.models.calendar_event import CalendarEvent, CalendarEventException
from app.models.garden import (
    GardenPointEvent,
    GardenProfile,
    UserAchievement,
    UserGardenItem,
)
from app.models.goal import Goal, GoalMilestone, VisionBoardItem
from app.models.habit import Habit, HabitLog
from app.models.reading import Book, BookQuote, ReadingProgressLog
from app.models.task import Task
from app.models.user import User
from app.models.wellness import BreathingSession, MoodEntry, SleepLog, WaterLog

EXPORT_VERSION = "1.0"
CHUNK_SIZE = 65536
YIELD_BATCH_SIZE = 500
_DANGEROUS_CSV_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _dt_iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    aware = ensure_utc_aware(value)
    return aware.isoformat() if aware is not None else None


def _date_iso(value: date | None) -> str | None:
    if value is None:
        return None
    return value.isoformat()


def _decimal_str(value: Decimal | None) -> str | None:
    if value is None:
        return None
    return str(value)


def sanitize_csv_cell(value: Any) -> str:
    """Escape spreadsheet formula prefixes while preserving nulls and ordinary text."""
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, datetime):
        return _dt_iso(value) or ""
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, (list, dict)):
        text_val = json.dumps(value, ensure_ascii=False)
    else:
        text_val = str(value)

    if text_val.startswith(_DANGEROUS_CSV_PREFIXES):
        return f"'{text_val}"
    return text_val


def iter_spooled_file(spooled: tempfile.SpooledTemporaryFile) -> Iterator[bytes]:
    """Stream chunks from a SpooledTemporaryFile and close it when finished."""
    try:
        spooled.seek(0)
        while True:
            chunk = spooled.read(CHUNK_SIZE)
            if not chunk:
                break
            yield chunk
    finally:
        spooled.close()


def _serialize_account(user: User) -> dict[str, Any]:
    prefs = user.preferences
    return {
        "id": user.id,
        "email": user.email,
        "display_name": user.display_name,
        "avatar_key": user.avatar_key,
        "is_active": user.is_active,
        "created_at": _dt_iso(user.created_at),
        "updated_at": _dt_iso(user.updated_at),
        "preferences": (
            {
                "theme": prefs.theme,
                "week_start_day": prefs.week_start_day,
                "time_format": prefs.time_format,
                "timezone": prefs.timezone,
                "reduced_motion": prefs.reduced_motion,
                "daily_water_goal_ml": prefs.daily_water_goal_ml,
                "preferred_currency": prefs.preferred_currency,
                "show_budget_on_dashboard": prefs.show_budget_on_dashboard,
                "updated_at": _dt_iso(prefs.updated_at),
            }
            if prefs is not None
            else None
        ),
    }


def _iter_tasks(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(Task)
        .where(Task.user_id == user_id)
        .order_by(Task.created_at.asc(), Task.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for t in db.scalars(stmt):
        yield {
            "id": t.id,
            "goal_id": t.goal_id,
            "title": t.title,
            "notes": t.notes,
            "status": t.status,
            "priority": t.priority,
            "category": t.category,
            "due_date": _date_iso(t.due_date),
            "due_time": t.due_time.isoformat() if t.due_time else None,
            "estimated_minutes": t.estimated_minutes,
            "completed_at": _dt_iso(t.completed_at),
            "created_at": _dt_iso(t.created_at),
            "updated_at": _dt_iso(t.updated_at),
        }


def _iter_habits(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(Habit)
        .where(Habit.user_id == user_id)
        .order_by(Habit.created_at.asc(), Habit.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for h in db.scalars(stmt):
        yield {
            "id": h.id,
            "goal_id": h.goal_id,
            "title": h.title,
            "description": h.description,
            "frequency_type": h.frequency_type,
            "custom_days": h.custom_days,
            "target_per_day": h.target_per_day,
            "icon": h.icon,
            "color": h.color,
            "is_archived": h.is_archived,
            "created_at": _dt_iso(h.created_at),
            "updated_at": _dt_iso(h.updated_at),
        }


def _iter_habit_logs(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(HabitLog)
        .where(HabitLog.user_id == user_id)
        .order_by(HabitLog.log_date.asc(), HabitLog.habit_id.asc(), HabitLog.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for log in db.scalars(stmt):
        yield {
            "id": log.id,
            "habit_id": log.habit_id,
            "log_date": _date_iso(log.log_date),
            "completed_count": log.completed_count,
            "is_completed": log.is_completed,
            "created_at": _dt_iso(log.created_at),
        }


def _iter_calendar_events(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(CalendarEvent)
        .where(CalendarEvent.user_id == user_id)
        .order_by(CalendarEvent.start_at.asc(), CalendarEvent.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for ev in db.scalars(stmt):
        yield {
            "id": ev.id,
            "title": ev.title,
            "description": ev.description,
            "start_at": _dt_iso(ev.start_at),
            "end_at": _dt_iso(ev.end_at),
            "all_day": ev.all_day,
            "color_tag": ev.color_tag,
            "category": ev.category,
            "recurrence_frequency": ev.recurrence_frequency,
            "recurrence_interval": ev.recurrence_interval,
            "recurrence_days_of_week": ev.recurrence_days_of_week,
            "recurrence_end_date": _date_iso(ev.recurrence_end_date),
            "recurrence_count": ev.recurrence_count,
            "created_at": _dt_iso(ev.created_at),
            "updated_at": _dt_iso(ev.updated_at),
        }


def _iter_calendar_exceptions(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(CalendarEventException)
        .where(CalendarEventException.user_id == user_id)
        .order_by(
            CalendarEventException.event_id.asc(),
            CalendarEventException.occurrence_date.asc(),
            CalendarEventException.id.asc(),
        )
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for exc in db.scalars(stmt):
        yield {
            "id": exc.id,
            "event_id": exc.event_id,
            "occurrence_date": _date_iso(exc.occurrence_date),
            "is_cancelled": exc.is_cancelled,
            "override_title": exc.override_title,
            "override_description": exc.override_description,
            "override_start_at": _dt_iso(exc.override_start_at),
            "override_end_at": _dt_iso(exc.override_end_at),
            "override_all_day": exc.override_all_day,
            "override_color_tag": exc.override_color_tag,
            "override_category": exc.override_category,
            "created_at": _dt_iso(exc.created_at),
            "updated_at": _dt_iso(exc.updated_at),
        }


def _iter_budget_categories(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(BudgetCategory)
        .where(BudgetCategory.user_id == user_id)
        .order_by(BudgetCategory.type.asc(), BudgetCategory.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for cat in db.scalars(stmt):
        yield {
            "id": cat.id,
            "name": cat.name,
            "type": cat.type,
            "icon": cat.icon,
            "color": cat.color,
            "is_default": cat.is_default,
            "is_archived": cat.is_archived,
            "created_at": _dt_iso(cat.created_at),
            "updated_at": _dt_iso(cat.updated_at),
        }


def _iter_budget_transactions(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(BudgetTransaction)
        .where(BudgetTransaction.user_id == user_id)
        .order_by(BudgetTransaction.transaction_date.asc(), BudgetTransaction.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for tx in db.scalars(stmt):
        yield {
            "id": tx.id,
            "category_id": tx.category_id,
            "related_transaction_id": tx.related_transaction_id,
            "type": tx.type,
            "amount": _decimal_str(tx.amount),
            "currency": tx.currency,
            "transaction_date": _date_iso(tx.transaction_date),
            "payment_method": tx.payment_method,
            "description": tx.description,
            "notes": tx.notes,
            "created_at": _dt_iso(tx.created_at),
            "updated_at": _dt_iso(tx.updated_at),
        }


def _iter_monthly_budgets(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(MonthlyBudget)
        .where(MonthlyBudget.user_id == user_id)
        .order_by(MonthlyBudget.year.asc(), MonthlyBudget.month.asc(), MonthlyBudget.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for mb in db.scalars(stmt):
        yield {
            "id": mb.id,
            "year": mb.year,
            "month": mb.month,
            "overall_limit": _decimal_str(mb.overall_limit),
            "currency": mb.currency,
            "created_at": _dt_iso(mb.created_at),
            "updated_at": _dt_iso(mb.updated_at),
        }


def _iter_category_budgets(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(CategoryBudget)
        .where(CategoryBudget.user_id == user_id)
        .order_by(CategoryBudget.monthly_budget_id.asc(), CategoryBudget.category_id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for cb in db.scalars(stmt):
        yield {
            "id": cb.id,
            "monthly_budget_id": cb.monthly_budget_id,
            "category_id": cb.category_id,
            "allocated_amount": _decimal_str(cb.allocated_amount),
            "created_at": _dt_iso(cb.created_at),
            "updated_at": _dt_iso(cb.updated_at),
        }


def _iter_savings_goals(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(SavingsGoal)
        .where(SavingsGoal.user_id == user_id)
        .order_by(SavingsGoal.created_at.asc(), SavingsGoal.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for sg in db.scalars(stmt):
        yield {
            "id": sg.id,
            "name": sg.name,
            "target_amount": _decimal_str(sg.target_amount),
            "currency": sg.currency,
            "target_date": _date_iso(sg.target_date),
            "icon": sg.icon,
            "color": sg.color,
            "status": sg.status,
            "created_at": _dt_iso(sg.created_at),
            "updated_at": _dt_iso(sg.updated_at),
        }


def _iter_savings_contributions(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(SavingsContribution)
        .where(SavingsContribution.user_id == user_id)
        .order_by(SavingsContribution.contribution_date.asc(), SavingsContribution.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for sc in db.scalars(stmt):
        yield {
            "id": sc.id,
            "goal_id": sc.goal_id,
            "amount": _decimal_str(sc.amount),
            "currency": sc.currency,
            "contribution_date": _date_iso(sc.contribution_date),
            "note": sc.note,
            "created_at": _dt_iso(sc.created_at),
        }


def _iter_books(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(Book)
        .where(Book.user_id == user_id)
        .order_by(Book.created_at.asc(), Book.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for b in db.scalars(stmt):
        yield {
            "id": b.id,
            "title": b.title,
            "author": b.author,
            "status": b.status,
            "total_pages": b.total_pages,
            "current_page": b.current_page,
            "rating": b.rating,
            "cover_image_url": b.cover_image_url,
            "personal_notes": b.personal_notes,
            "started_at": _date_iso(b.started_at),
            "completed_at": _date_iso(b.completed_at),
            "created_at": _dt_iso(b.created_at),
            "updated_at": _dt_iso(b.updated_at),
        }


def _iter_reading_progress_logs(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(ReadingProgressLog)
        .where(ReadingProgressLog.user_id == user_id)
        .order_by(ReadingProgressLog.log_date.asc(), ReadingProgressLog.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for log in db.scalars(stmt):
        yield {
            "id": log.id,
            "book_id": log.book_id,
            "log_date": _date_iso(log.log_date),
            "previous_page": log.previous_page,
            "new_page": log.new_page,
            "pages_read": log.pages_read,
            "note": log.note,
            "created_at": _dt_iso(log.created_at),
        }


def _iter_book_quotes(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(BookQuote)
        .where(BookQuote.user_id == user_id)
        .order_by(BookQuote.book_id.asc(), BookQuote.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for q in db.scalars(stmt):
        yield {
            "id": q.id,
            "book_id": q.book_id,
            "quote_text": q.quote_text,
            "page_number": q.page_number,
            "note": q.note,
            "created_at": _dt_iso(q.created_at),
        }


def _iter_goals(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(Goal)
        .where(Goal.user_id == user_id)
        .order_by(Goal.created_at.asc(), Goal.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for g in db.scalars(stmt):
        yield {
            "id": g.id,
            "title": g.title,
            "description": g.description,
            "horizon": g.horizon,
            "category": g.category,
            "priority": g.priority,
            "status": g.status,
            "progress_mode": g.progress_mode,
            "manual_progress_pct": g.manual_progress_pct,
            "cover_image_url": g.cover_image_url,
            "start_date": _date_iso(g.start_date),
            "target_date": _date_iso(g.target_date),
            "completed_at": _date_iso(g.completed_at),
            "archived_at": _dt_iso(g.archived_at),
            "created_at": _dt_iso(g.created_at),
            "updated_at": _dt_iso(g.updated_at),
        }


def _iter_goal_milestones(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(GoalMilestone)
        .where(GoalMilestone.user_id == user_id)
        .order_by(GoalMilestone.goal_id.asc(), GoalMilestone.sort_order.asc(), GoalMilestone.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for m in db.scalars(stmt):
        yield {
            "id": m.id,
            "goal_id": m.goal_id,
            "title": m.title,
            "due_date": _date_iso(m.due_date),
            "is_completed": m.is_completed,
            "completed_at": _dt_iso(m.completed_at),
            "sort_order": m.sort_order,
            "created_at": _dt_iso(m.created_at),
            "updated_at": _dt_iso(m.updated_at),
        }


def _iter_vision_board_items(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(VisionBoardItem)
        .where(VisionBoardItem.user_id == user_id)
        .order_by(VisionBoardItem.position.asc(), VisionBoardItem.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for v in db.scalars(stmt):
        yield {
            "id": v.id,
            "goal_id": v.goal_id,
            "title": v.title,
            "affirmation": v.affirmation,
            "image_url": v.image_url,
            "theme_group": v.theme_group,
            "position": v.position,
            "created_at": _dt_iso(v.created_at),
            "updated_at": _dt_iso(v.updated_at),
        }


def _iter_water_logs(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(WaterLog)
        .where(WaterLog.user_id == user_id)
        .order_by(WaterLog.log_date.asc(), WaterLog.logged_at.asc(), WaterLog.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for w in db.scalars(stmt):
        yield {
            "id": w.id,
            "log_date": _date_iso(w.log_date),
            "amount_ml": w.amount_ml,
            "logged_at": _dt_iso(w.logged_at),
            "note": w.note,
            "created_at": _dt_iso(w.created_at),
            "updated_at": _dt_iso(w.updated_at),
        }


def _iter_mood_entries(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(MoodEntry)
        .where(MoodEntry.user_id == user_id)
        .order_by(MoodEntry.log_date.asc(), MoodEntry.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for m in db.scalars(stmt):
        yield {
            "id": m.id,
            "log_date": _date_iso(m.log_date),
            "mood_level": m.mood_level,
            "emotion_tags": m.emotion_tags,
            "journal_note": m.journal_note,
            "created_at": _dt_iso(m.created_at),
            "updated_at": _dt_iso(m.updated_at),
        }


def _iter_breathing_sessions(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(BreathingSession)
        .where(BreathingSession.user_id == user_id)
        .order_by(BreathingSession.local_date.asc(), BreathingSession.completed_at.asc(), BreathingSession.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for bs in db.scalars(stmt):
        yield {
            "id": bs.id,
            "pattern": bs.pattern,
            "duration_seconds": bs.duration_seconds,
            "local_date": _date_iso(bs.local_date),
            "completed_at": _dt_iso(bs.completed_at),
            "created_at": _dt_iso(bs.created_at),
        }


def _iter_sleep_logs(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(SleepLog)
        .where(SleepLog.user_id == user_id)
        .order_by(SleepLog.sleep_date.asc(), SleepLog.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for sl in db.scalars(stmt):
        yield {
            "id": sl.id,
            "sleep_date": _date_iso(sl.sleep_date),
            "bedtime_at": _dt_iso(sl.bedtime_at),
            "wake_at": _dt_iso(sl.wake_at),
            "duration_minutes": sl.duration_minutes,
            "quality_rating": sl.quality_rating,
            "created_at": _dt_iso(sl.created_at),
            "updated_at": _dt_iso(sl.updated_at),
        }


def _get_garden_profile(db: Session, user_id: int) -> dict[str, Any] | None:
    gp = db.scalar(select(GardenProfile).where(GardenProfile.user_id == user_id))
    if gp is None:
        return None
    return {
        "total_points": gp.total_points,
        "tree_stage": gp.tree_stage,
        "season_theme": gp.season_theme,
        "last_shaken_at": _dt_iso(gp.last_shaken_at),
        "updated_at": _dt_iso(gp.updated_at),
    }


def _iter_garden_items(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(UserGardenItem)
        .options(joinedload(UserGardenItem.item))
        .where(UserGardenItem.user_id == user_id)
        .order_by(UserGardenItem.unlocked_at.asc(), UserGardenItem.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for ui in db.scalars(stmt):
        yield {
            "id": ui.id,
            "item_id": ui.item_id,
            "slug": ui.item.slug if ui.item else None,
            "name": ui.item.name if ui.item else None,
            "category": ui.item.category if ui.item else None,
            "season": ui.item.season if ui.item else None,
            "is_placed": ui.is_placed,
            "slot_position": ui.slot_position,
            "unlocked_at": _dt_iso(ui.unlocked_at),
        }


def _iter_garden_achievements(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(UserAchievement)
        .options(joinedload(UserAchievement.achievement))
        .where(UserAchievement.user_id == user_id)
        .order_by(UserAchievement.unlocked_at.asc(), UserAchievement.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for ua in db.scalars(stmt):
        yield {
            "id": ua.id,
            "achievement_id": ua.achievement_id,
            "slug": ua.achievement.slug if ua.achievement else None,
            "title": ua.achievement.title if ua.achievement else None,
            "bonus_points": ua.achievement.bonus_points if ua.achievement else None,
            "unlocked_at": _dt_iso(ua.unlocked_at),
        }


def _iter_garden_point_events(db: Session, user_id: int) -> Iterator[dict[str, Any]]:
    stmt = (
        select(GardenPointEvent)
        .where(GardenPointEvent.user_id == user_id)
        .order_by(GardenPointEvent.created_at.asc(), GardenPointEvent.id.asc())
        .execution_options(yield_per=YIELD_BATCH_SIZE)
    )
    for ev in db.scalars(stmt):
        yield {
            "id": ev.id,
            "source_type": ev.source_type,
            "source_id": ev.source_id,
            "event_key": ev.event_key,
            "points": ev.points,
            "description": ev.description,
            "created_at": _dt_iso(ev.created_at),
        }


CSV_MODULE_SPECS: dict[str, tuple[list[str], Callable[[Session, int], Iterator[dict[str, Any]]]]] = {
    "tasks": (
        [
            "id",
            "goal_id",
            "title",
            "notes",
            "status",
            "priority",
            "category",
            "due_date",
            "due_time",
            "estimated_minutes",
            "completed_at",
            "created_at",
            "updated_at",
        ],
        _iter_tasks,
    ),
    "habits": (
        [
            "id",
            "goal_id",
            "title",
            "description",
            "frequency_type",
            "custom_days",
            "target_per_day",
            "icon",
            "color",
            "is_archived",
            "created_at",
            "updated_at",
        ],
        _iter_habits,
    ),
    "habit_logs": (
        ["id", "habit_id", "log_date", "completed_count", "is_completed", "created_at"],
        _iter_habit_logs,
    ),
    "calendar_events": (
        [
            "id",
            "title",
            "description",
            "start_at",
            "end_at",
            "all_day",
            "color_tag",
            "category",
            "recurrence_frequency",
            "recurrence_interval",
            "recurrence_days_of_week",
            "recurrence_end_date",
            "recurrence_count",
            "created_at",
            "updated_at",
        ],
        _iter_calendar_events,
    ),
    "calendar_exceptions": (
        [
            "id",
            "event_id",
            "occurrence_date",
            "is_cancelled",
            "override_title",
            "override_description",
            "override_start_at",
            "override_end_at",
            "override_all_day",
            "override_color_tag",
            "override_category",
            "created_at",
            "updated_at",
        ],
        _iter_calendar_exceptions,
    ),
    "budget_categories": (
        ["id", "name", "type", "icon", "color", "is_default", "is_archived", "created_at", "updated_at"],
        _iter_budget_categories,
    ),
    "budget_transactions": (
        [
            "id",
            "category_id",
            "related_transaction_id",
            "type",
            "amount",
            "currency",
            "transaction_date",
            "payment_method",
            "description",
            "notes",
            "created_at",
            "updated_at",
        ],
        _iter_budget_transactions,
    ),
    "monthly_budgets": (
        ["id", "year", "month", "overall_limit", "currency", "created_at", "updated_at"],
        _iter_monthly_budgets,
    ),
    "category_budgets": (
        ["id", "monthly_budget_id", "category_id", "allocated_amount", "created_at", "updated_at"],
        _iter_category_budgets,
    ),
    "savings_goals": (
        ["id", "name", "target_amount", "currency", "target_date", "icon", "color", "status", "created_at", "updated_at"],
        _iter_savings_goals,
    ),
    "savings_contributions": (
        ["id", "goal_id", "amount", "currency", "contribution_date", "note", "created_at"],
        _iter_savings_contributions,
    ),
    "books": (
        [
            "id",
            "title",
            "author",
            "status",
            "total_pages",
            "current_page",
            "rating",
            "cover_image_url",
            "personal_notes",
            "started_at",
            "completed_at",
            "created_at",
            "updated_at",
        ],
        _iter_books,
    ),
    "reading_progress_logs": (
        ["id", "book_id", "log_date", "previous_page", "new_page", "pages_read", "note", "created_at"],
        _iter_reading_progress_logs,
    ),
    "book_quotes": (
        ["id", "book_id", "quote_text", "page_number", "note", "created_at"],
        _iter_book_quotes,
    ),
    "goals": (
        [
            "id",
            "title",
            "description",
            "horizon",
            "category",
            "priority",
            "status",
            "progress_mode",
            "manual_progress_pct",
            "cover_image_url",
            "start_date",
            "target_date",
            "completed_at",
            "archived_at",
            "created_at",
            "updated_at",
        ],
        _iter_goals,
    ),
    "goal_milestones": (
        ["id", "goal_id", "title", "due_date", "is_completed", "completed_at", "sort_order", "created_at", "updated_at"],
        _iter_goal_milestones,
    ),
    "vision_board_items": (
        ["id", "goal_id", "title", "affirmation", "image_url", "theme_group", "position", "created_at", "updated_at"],
        _iter_vision_board_items,
    ),
    "water_logs": (
        ["id", "log_date", "amount_ml", "logged_at", "note", "created_at", "updated_at"],
        _iter_water_logs,
    ),
    "mood_entries": (
        ["id", "log_date", "mood_level", "emotion_tags", "journal_note", "created_at", "updated_at"],
        _iter_mood_entries,
    ),
    "breathing_sessions": (
        ["id", "pattern", "duration_seconds", "local_date", "completed_at", "created_at"],
        _iter_breathing_sessions,
    ),
    "sleep_logs": (
        ["id", "sleep_date", "bedtime_at", "wake_at", "duration_minutes", "quality_rating", "created_at", "updated_at"],
        _iter_sleep_logs,
    ),
    "garden_items": (
        ["id", "item_id", "slug", "name", "category", "season", "is_placed", "slot_position", "unlocked_at"],
        _iter_garden_items,
    ),
    "garden_achievements": (
        ["id", "achievement_id", "slug", "title", "bonus_points", "unlocked_at"],
        _iter_garden_achievements,
    ),
    "garden_point_events": (
        ["id", "source_type", "source_id", "event_key", "points", "description", "created_at"],
        _iter_garden_point_events,
    ),
}


def _write_json_array(
    writer: io.TextIOWrapper,
    rows: Iterator[dict[str, Any]],
) -> None:
    writer.write("[")
    first = True
    for row in rows:
        if not first:
            writer.write(",")
        writer.write(json.dumps(row, ensure_ascii=False))
        first = False
    writer.write("]")


def build_json_export_spool(
    db: Session,
    *,
    user: User,
) -> tuple[tempfile.SpooledTemporaryFile, str]:
    """Incrementally serialize the full user export into a bounded SpooledTemporaryFile."""
    tz_name = user.preferences.timezone if user.preferences and user.preferences.timezone else "UTC"
    exported_at = datetime.now(timezone.utc).isoformat()
    filename = f"softhour-export-{get_user_today(user).isoformat()}.json"

    spool = tempfile.SpooledTemporaryFile(max_size=4 * 1024 * 1024, mode="w+b")
    try:
        text_stream = io.TextIOWrapper(spool, encoding="utf-8", newline="")
        text_stream.write("{")
        text_stream.write(f'"export_version":{json.dumps(EXPORT_VERSION)},')
        text_stream.write(f'"exported_at":{json.dumps(exported_at)},')
        text_stream.write(f'"timezone":{json.dumps(tz_name)},')
        text_stream.write(f'"account":{json.dumps(_serialize_account(user), ensure_ascii=False)},')
        text_stream.write('"modules":{')

        # Tasks
        text_stream.write('"tasks":')
        _write_json_array(text_stream, _iter_tasks(db, user.id))

        # Habits
        text_stream.write(',"habits":{"items":')
        _write_json_array(text_stream, _iter_habits(db, user.id))
        text_stream.write(',"logs":')
        _write_json_array(text_stream, _iter_habit_logs(db, user.id))
        text_stream.write("}")

        # Calendar
        text_stream.write(',"calendar":{"events":')
        _write_json_array(text_stream, _iter_calendar_events(db, user.id))
        text_stream.write(',"exceptions":')
        _write_json_array(text_stream, _iter_calendar_exceptions(db, user.id))
        text_stream.write("}")

        # Budget
        text_stream.write(',"budget":{"categories":')
        _write_json_array(text_stream, _iter_budget_categories(db, user.id))
        text_stream.write(',"transactions":')
        _write_json_array(text_stream, _iter_budget_transactions(db, user.id))
        text_stream.write(',"monthly_budgets":')
        _write_json_array(text_stream, _iter_monthly_budgets(db, user.id))
        text_stream.write(',"category_budgets":')
        _write_json_array(text_stream, _iter_category_budgets(db, user.id))
        text_stream.write(',"savings_goals":')
        _write_json_array(text_stream, _iter_savings_goals(db, user.id))
        text_stream.write(',"savings_contributions":')
        _write_json_array(text_stream, _iter_savings_contributions(db, user.id))
        text_stream.write("}")

        # Reading
        text_stream.write(',"reading":{"books":')
        _write_json_array(text_stream, _iter_books(db, user.id))
        text_stream.write(',"progress_logs":')
        _write_json_array(text_stream, _iter_reading_progress_logs(db, user.id))
        text_stream.write(',"quotes":')
        _write_json_array(text_stream, _iter_book_quotes(db, user.id))
        text_stream.write("}")

        # Goals & Vision Board
        text_stream.write(',"goals":{"items":')
        _write_json_array(text_stream, _iter_goals(db, user.id))
        text_stream.write(',"milestones":')
        _write_json_array(text_stream, _iter_goal_milestones(db, user.id))
        text_stream.write(',"vision_board_items":')
        _write_json_array(text_stream, _iter_vision_board_items(db, user.id))
        text_stream.write("}")

        # Wellness & Sleep
        text_stream.write(',"wellness":{"water_logs":')
        _write_json_array(text_stream, _iter_water_logs(db, user.id))
        text_stream.write(',"mood_entries":')
        _write_json_array(text_stream, _iter_mood_entries(db, user.id))
        text_stream.write(',"breathing_sessions":')
        _write_json_array(text_stream, _iter_breathing_sessions(db, user.id))
        text_stream.write(',"sleep_logs":')
        _write_json_array(text_stream, _iter_sleep_logs(db, user.id))
        text_stream.write("}")

        # Growth Garden
        text_stream.write(',"garden":{"profile":')
        text_stream.write(json.dumps(_get_garden_profile(db, user.id), ensure_ascii=False))
        text_stream.write(',"items":')
        _write_json_array(text_stream, _iter_garden_items(db, user.id))
        text_stream.write(',"achievements":')
        _write_json_array(text_stream, _iter_garden_achievements(db, user.id))
        text_stream.write(',"point_events":')
        _write_json_array(text_stream, _iter_garden_point_events(db, user.id))
        text_stream.write("}")

        text_stream.write("}}")
        text_stream.flush()
        text_stream.detach()
        return spool, filename
    except Exception:
        spool.close()
        raise


def _write_csv_to_stream(
    text_stream: io.TextIOBase,
    columns: list[str],
    rows: Iterator[dict[str, Any]],
) -> int:
    writer = csv.writer(text_stream, quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")
    writer.writerow(columns)
    count = 0
    for row in rows:
        writer.writerow([sanitize_csv_cell(row.get(col)) for col in columns])
        count += 1
    return count


def build_csv_export_spool(
    db: Session,
    *,
    user: User,
    module_name: str,
) -> tuple[tempfile.SpooledTemporaryFile, str]:
    """Generate a single sanitized CSV file in a bounded SpooledTemporaryFile."""
    if module_name not in CSV_MODULE_SPECS:
        valid = ", ".join(sorted(CSV_MODULE_SPECS.keys()))
        raise AppException(
            code="UNSUPPORTED_EXPORT_MODULE",
            message=f"Unsupported export module '{module_name}'. Valid modules: {valid}.",
            status_code=422,
        )

    columns, row_iter_fn = CSV_MODULE_SPECS[module_name]
    filename = f"softhour-export-{module_name}-{get_user_today(user).isoformat()}.csv"

    spool = tempfile.SpooledTemporaryFile(max_size=4 * 1024 * 1024, mode="w+b")
    try:
        text_stream = io.TextIOWrapper(spool, encoding="utf-8", newline="")
        _write_csv_to_stream(text_stream, columns, row_iter_fn(db, user.id))
        text_stream.flush()
        text_stream.detach()
        return spool, filename
    except Exception:
        spool.close()
        raise


def build_zip_bundle_spool(
    db: Session,
    *,
    user: User,
) -> tuple[tempfile.SpooledTemporaryFile, str]:
    """Build a ZIP archive containing all CSV files and manifest.json."""
    tz_name = user.preferences.timezone if user.preferences and user.preferences.timezone else "UTC"
    exported_at = datetime.now(timezone.utc).isoformat()
    filename = f"softhour-export-{get_user_today(user).isoformat()}.zip"

    spool = tempfile.SpooledTemporaryFile(max_size=8 * 1024 * 1024, mode="w+b")
    try:
        file_counts: dict[str, int] = {}
        with zipfile.ZipFile(spool, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
            for module_name, (columns, row_iter_fn) in CSV_MODULE_SPECS.items():
                csv_filename = f"{module_name}.csv"
                with zf.open(csv_filename, mode="w") as member_raw:
                    member_text = io.TextIOWrapper(member_raw, encoding="utf-8", newline="")
                    count = _write_csv_to_stream(
                        member_text, columns, row_iter_fn(db, user.id)
                    )
                    member_text.flush()
                file_counts[csv_filename] = count

            manifest = {
                "export_version": EXPORT_VERSION,
                "exported_at": exported_at,
                "timezone": tz_name,
                "account": _serialize_account(user),
                "included_files": [
                    {"filename": name, "record_count": cnt}
                    for name, cnt in file_counts.items()
                ],
                "relationships": {
                    "tasks.goal_id": "goals.id",
                    "habits.goal_id": "goals.id",
                    "habit_logs.habit_id": "habits.id",
                    "calendar_exceptions.event_id": "calendar_events.id",
                    "budget_transactions.category_id": "budget_categories.id",
                    "budget_transactions.related_transaction_id": "budget_transactions.id",
                    "category_budgets.monthly_budget_id": "monthly_budgets.id",
                    "category_budgets.category_id": "budget_categories.id",
                    "savings_contributions.goal_id": "savings_goals.id",
                    "reading_progress_logs.book_id": "books.id",
                    "book_quotes.book_id": "books.id",
                    "goal_milestones.goal_id": "goals.id",
                    "vision_board_items.goal_id": "goals.id",
                },
                "serialization_conventions": {
                    "dates": "ISO 8601 date (YYYY-MM-DD)",
                    "timestamps": "ISO 8601 UTC datetime",
                    "monetary": "Exact decimal strings (DECIMAL(19,4)); no float conversion",
                    "csv_formula_protection": "Leading =, +, -, @, tab, or CR prefixed with single quote",
                },
            }
            zf.writestr(
                "manifest.json",
                json.dumps(manifest, ensure_ascii=False, indent=2),
            )
        return spool, filename
    except Exception:
        spool.close()
        raise
