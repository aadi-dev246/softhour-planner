from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models.calendar_event import CalendarEvent
from app.models.goal import Goal, VisionBoardItem
from app.models.habit import Habit
from app.models.reading import Book
from app.models.task import Task
from app.models.user import User
from app.schemas.search import (
    SearchBookItem,
    SearchCalendarEventItem,
    SearchGoalItem,
    SearchGroupedResults,
    SearchHabitItem,
    SearchTaskItem,
    SearchVisionBoardItem,
    UnifiedSearchResponse,
)


def _escape_like(term: str) -> str:
    """Escape SQL LIKE wildcards so literal %, _, and \\ match safely."""
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def unified_search(
    db: Session,
    *,
    user: User,
    query: str,
    limit: int = 5,
) -> UnifiedSearchResponse:
    pattern = f"%{_escape_like(query)}%"

    tasks = db.scalars(
        select(Task)
        .where(Task.user_id == user.id, Task.title.ilike(pattern, escape="\\"))
        .order_by(Task.updated_at.desc(), Task.id.desc())
        .limit(limit)
    ).all()

    habits = db.scalars(
        select(Habit)
        .where(Habit.user_id == user.id, Habit.title.ilike(pattern, escape="\\"))
        .order_by(Habit.updated_at.desc(), Habit.id.desc())
        .limit(limit)
    ).all()

    calendar_events = db.scalars(
        select(CalendarEvent)
        .where(
            CalendarEvent.user_id == user.id,
            CalendarEvent.title.ilike(pattern, escape="\\"),
        )
        .order_by(CalendarEvent.start_at.desc(), CalendarEvent.id.desc())
        .limit(limit)
    ).all()

    reading_books = db.scalars(
        select(Book)
        .where(
            Book.user_id == user.id,
            or_(
                Book.title.ilike(pattern, escape="\\"),
                Book.author.ilike(pattern, escape="\\"),
            ),
        )
        .order_by(Book.updated_at.desc(), Book.id.desc())
        .limit(limit)
    ).all()

    goals = db.scalars(
        select(Goal)
        .where(Goal.user_id == user.id, Goal.title.ilike(pattern, escape="\\"))
        .order_by(Goal.updated_at.desc(), Goal.id.desc())
        .limit(limit)
    ).all()

    vision_items = db.scalars(
        select(VisionBoardItem)
        .where(
            VisionBoardItem.user_id == user.id,
            VisionBoardItem.title.ilike(pattern, escape="\\"),
        )
        .order_by(VisionBoardItem.updated_at.desc(), VisionBoardItem.id.desc())
        .limit(limit)
    ).all()

    grouped = SearchGroupedResults(
        tasks=[SearchTaskItem.model_validate(t) for t in tasks],
        habits=[SearchHabitItem.model_validate(h) for h in habits],
        calendar_events=[SearchCalendarEventItem.model_validate(e) for e in calendar_events],
        reading_books=[SearchBookItem.model_validate(b) for b in reading_books],
        goals=[SearchGoalItem.model_validate(g) for g in goals],
        vision_board_items=[SearchVisionBoardItem.model_validate(v) for v in vision_items],
    )

    total = (
        len(grouped.tasks)
        + len(grouped.habits)
        + len(grouped.calendar_events)
        + len(grouped.reading_books)
        + len(grouped.goals)
        + len(grouped.vision_board_items)
    )

    return UnifiedSearchResponse(query=query, results=grouped, total=total)
