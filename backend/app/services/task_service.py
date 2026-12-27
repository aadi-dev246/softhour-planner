from typing import Literal, Optional

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.datetime_utils import get_user_today, utc_now_naive
from app.core.exceptions import AppException, ResourceNotFoundError
from app.models.goal import Goal
from app.models.task import Task
from app.models.user import User
from app.schemas.garden import GardenAwardSummary
from app.schemas.task import TaskCreate, TaskOut, TaskUpdate
from app.services import garden_service


def _get_user_task(db: Session, user_id: int, task_id: int) -> Task:
    task = db.scalar(select(Task).where(Task.id == task_id, Task.user_id == user_id))
    if task is None:
        raise ResourceNotFoundError(message="Task not found.")
    return task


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


def _to_task_out(
    task: Task,
    garden_award: Optional[GardenAwardSummary] = None,
) -> TaskOut:
    out = TaskOut.model_validate(task)
    out.reward_event_key = f"task_complete:{task.id}" if task.status == "done" else None
    out.garden_award = garden_award
    return out


def list_tasks(
    db: Session,
    *,
    user: User,
    filter_type: Literal["today", "upcoming", "all", "completed"] = "all",
    priority: Optional[Literal["low", "medium", "high"]] = None,
    category: Optional[str] = None,
    search: Optional[str] = None,
) -> list[TaskOut]:
    user_today = get_user_today(user)
    stmt = select(Task).where(Task.user_id == user.id)

    if filter_type == "today":
        stmt = stmt.where(Task.status != "done", Task.due_date == user_today)
    elif filter_type == "upcoming":
        stmt = stmt.where(Task.status != "done", Task.due_date > user_today)
    elif filter_type == "completed":
        stmt = stmt.where(Task.status == "done")

    if priority is not None:
        stmt = stmt.where(Task.priority == priority)

    if category is not None and category.strip():
        stmt = stmt.where(Task.category == category.strip())

    if search is not None and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(or_(Task.title.ilike(pattern), Task.notes.ilike(pattern)))

    stmt = stmt.order_by(
        Task.due_date.is_(None).asc(),
        Task.due_date.asc(),
        Task.created_at.desc(),
        Task.id.desc(),
    )
    tasks = db.scalars(stmt).all()
    return [_to_task_out(t) for t in tasks]


def create_task(db: Session, *, user: User, payload: TaskCreate) -> TaskOut:
    _validate_goal_association(db, user.id, payload.goal_id)

    completed_at = utc_now_naive() if payload.status == "done" else None
    task = Task(
        user_id=user.id,
        goal_id=payload.goal_id,
        title=payload.title,
        notes=payload.notes,
        status=payload.status,
        priority=payload.priority,
        category=payload.category,
        due_date=payload.due_date,
        due_time=payload.due_time,
        estimated_minutes=payload.estimated_minutes,
        completed_at=completed_at,
    )
    db.add(task)
    try:
        db.flush()

        garden_award = None
        if task.status == "done":
            garden_award = garden_service.award_points(
                db,
                user_id=user.id,
                source_type="task",
                source_id=task.id,
                event_key=f"task_complete:{task.id}",
                points=garden_service.REWARD_POINTS["task_complete"],
                description=f"Completed '{task.title}'",
            )

        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(task)
    return _to_task_out(task, garden_award=garden_award)


def update_task(
    db: Session,
    *,
    user: User,
    task_id: int,
    payload: TaskUpdate,
) -> TaskOut:
    task = _get_user_task(db, user.id, task_id)
    updates = payload.model_dump(exclude_unset=True)

    if "goal_id" in updates:
        _validate_goal_association(db, user.id, updates["goal_id"])

    previous_status = task.status
    next_status = updates.get("status", previous_status)

    if "status" in updates:
        if next_status == "done" and previous_status != "done":
            task.completed_at = utc_now_naive()
        elif next_status != "done" and previous_status == "done":
            task.completed_at = None
        # If previous_status == "done" and next_status == "done", preserve original completed_at.

    for field, value in updates.items():
        setattr(task, field, value)

    try:
        db.flush()

        garden_award = None
        if next_status == "done" and previous_status != "done":
            garden_award = garden_service.award_points(
                db,
                user_id=user.id,
                source_type="task",
                source_id=task.id,
                event_key=f"task_complete:{task.id}",
                points=garden_service.REWARD_POINTS["task_complete"],
                description=f"Completed '{task.title}'",
            )

        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(task)
    return _to_task_out(task, garden_award=garden_award)


def delete_task(db: Session, *, user: User, task_id: int) -> None:
    task = _get_user_task(db, user.id, task_id)
    db.delete(task)
    db.commit()
