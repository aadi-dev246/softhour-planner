import math
from typing import Optional

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.core.datetime_utils import get_user_today, utc_now_naive
from app.core.exceptions import AppException, ResourceNotFoundError
from app.models.goal import Goal, GoalMilestone, VisionBoardItem
from app.models.habit import Habit
from app.models.task import Task
from app.models.user import User
from app.schemas.garden import GardenAwardSummary
from app.schemas.goal import (
    GoalCreate,
    GoalDetailOut,
    GoalHorizon,
    GoalListResponse,
    GoalMilestoneCreate,
    GoalMilestoneOut,
    GoalMilestoneUpdate,
    GoalOut,
    GoalSort,
    GoalsSummaryOut,
    GoalStatus,
    GoalSummaryPreviewOut,
    GoalUpdate,
    LinkedHabitSummaryOut,
    LinkedTaskSummaryOut,
    MilestoneReorderRequest,
)
from app.services import garden_service


def _get_user_goal(
    db: Session, user_id: int, goal_id: int, *, lock: bool = False
) -> Goal:
    stmt = select(Goal).where(Goal.id == goal_id, Goal.user_id == user_id)
    if lock:
        stmt = stmt.with_for_update()
    goal = db.scalar(stmt)
    if goal is None:
        raise ResourceNotFoundError(message="Goal not found.")
    return goal


def _get_user_milestone(
    db: Session, user_id: int, goal_id: int, milestone_id: int
) -> GoalMilestone:
    milestone = db.scalar(
        select(GoalMilestone).where(
            GoalMilestone.id == milestone_id,
            GoalMilestone.goal_id == goal_id,
            GoalMilestone.user_id == user_id,
        )
    )
    if milestone is None:
        raise ResourceNotFoundError(message="Milestone not found.")
    return milestone


def _compute_milestone_counts(
    db: Session, user_id: int, goal_ids: list[int]
) -> tuple[dict[int, int], dict[int, int]]:
    if not goal_ids:
        return {}, {}
    rows = db.execute(
        select(
            GoalMilestone.goal_id,
            func.count(GoalMilestone.id),
            func.sum(case((GoalMilestone.is_completed.is_(True), 1), else_=0)),
        )
        .where(
            GoalMilestone.user_id == user_id,
            GoalMilestone.goal_id.in_(goal_ids),
        )
        .group_by(GoalMilestone.goal_id)
    ).all()
    totals: dict[int, int] = {}
    completed: dict[int, int] = {}
    for gid, total_cnt, comp_cnt in rows:
        totals[int(gid)] = int(total_cnt or 0)
        completed[int(gid)] = int(comp_cnt or 0)
    return totals, completed


def _compute_linked_counts(
    db: Session, user_id: int, goal_ids: list[int]
) -> tuple[dict[int, int], dict[int, int]]:
    if not goal_ids:
        return {}, {}
    task_rows = db.execute(
        select(Task.goal_id, func.count(Task.id))
        .where(Task.user_id == user_id, Task.goal_id.in_(goal_ids))
        .group_by(Task.goal_id)
    ).all()
    habit_rows = db.execute(
        select(Habit.goal_id, func.count(Habit.id))
        .where(Habit.user_id == user_id, Habit.goal_id.in_(goal_ids))
        .group_by(Habit.goal_id)
    ).all()
    return (
        {int(gid): int(cnt) for gid, cnt in task_rows if gid is not None},
        {int(gid): int(cnt) for gid, cnt in habit_rows if gid is not None},
    )


def _compute_progress_pct(
    goal: Goal, milestones_total: int, milestones_completed: int
) -> int:
    if goal.progress_mode == "milestones":
        return (
            round((milestones_completed / milestones_total) * 100)
            if milestones_total > 0
            else 0
        )
    return int(goal.manual_progress_pct)


def _to_goal_out(
    goal: Goal,
    *,
    milestones_total: int = 0,
    milestones_completed: int = 0,
    linked_tasks_count: int = 0,
    linked_habits_count: int = 0,
    garden_award: Optional[GardenAwardSummary] = None,
) -> GoalOut:
    progress_pct = _compute_progress_pct(goal, milestones_total, milestones_completed)
    return GoalOut(
        id=goal.id,
        title=goal.title,
        description=goal.description,
        category=goal.category,
        horizon=goal.horizon,
        priority=goal.priority,
        progress_mode=goal.progress_mode,
        manual_progress_pct=int(goal.manual_progress_pct),
        progress_pct=progress_pct,
        status=goal.status,
        start_date=goal.start_date,
        target_date=goal.target_date,
        cover_image_url=goal.cover_image_url,
        completed_at=goal.completed_at,
        archived_at=goal.archived_at,
        is_archived=goal.archived_at is not None,
        milestones_total=milestones_total,
        milestones_completed=milestones_completed,
        linked_tasks_count=linked_tasks_count,
        linked_habits_count=linked_habits_count,
        created_at=goal.created_at,
        updated_at=goal.updated_at,
        garden_award=garden_award,
    )


def _award_goal_completion(db: Session, *, user_id: int, goal: Goal) -> GardenAwardSummary:
    return garden_service.award_points(
        db,
        user_id=user_id,
        source_type="goal",
        source_id=goal.id,
        event_key=f"goal_complete:{goal.id}",
        points=garden_service.REWARD_POINTS["goal_complete"],
        description=f"Completed goal '{goal.title}'",
    )


def create_goal(db: Session, *, user: User, payload: GoalCreate) -> GoalOut:
    user_today = get_user_today(user)
    goal = Goal(
        user_id=user.id,
        title=payload.title,
        description=payload.description,
        category=payload.category,
        horizon=payload.horizon,
        priority=payload.priority,
        progress_mode=payload.progress_mode,
        manual_progress_pct=payload.manual_progress_pct,
        status=payload.status,
        start_date=payload.start_date,
        target_date=payload.target_date,
        cover_image_url=payload.cover_image_url,
        completed_at=user_today if payload.status == "completed" else None,
    )
    db.add(goal)

    try:
        db.flush()
        garden_award = None
        if payload.status == "completed":
            garden_award = _award_goal_completion(db, user_id=user.id, goal=goal)
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(goal)
    return _to_goal_out(goal, garden_award=garden_award)


def list_goals(
    db: Session,
    *,
    user: User,
    status: Optional[GoalStatus] = None,
    horizon: Optional[GoalHorizon] = None,
    category: Optional[str] = None,
    q: Optional[str] = None,
    include_archived: bool = False,
    archived_only: bool = False,
    sort: GoalSort = "updated_desc",
    page: int = 1,
    page_size: int = 20,
) -> GoalListResponse:
    base_where = [Goal.user_id == user.id]
    if archived_only:
        base_where.append(Goal.archived_at.is_not(None))
    elif not include_archived:
        base_where.append(Goal.archived_at.is_(None))

    if status is not None:
        base_where.append(Goal.status == status)
    if horizon is not None:
        base_where.append(Goal.horizon == horizon)
    if category is not None and category.strip():
        base_where.append(Goal.category == category.strip())
    if q is not None and q.strip():
        pattern = f"%{q.strip()}%"
        base_where.append(
            or_(Goal.title.ilike(pattern), Goal.description.ilike(pattern))
        )

    total = int(db.scalar(select(func.count(Goal.id)).where(*base_where)) or 0)

    if sort == "progress_desc":
        # Computed progress depends on milestones; sort in Python across user's filtered set
        all_rows = db.scalars(select(Goal).where(*base_where)).all()
        all_ids = [g.id for g in all_rows]
        m_totals, m_completed = _compute_milestone_counts(db, user.id, all_ids)
        all_rows.sort(
            key=lambda g: (
                -_compute_progress_pct(
                    g, m_totals.get(g.id, 0), m_completed.get(g.id, 0)
                ),
                -g.id,
            )
        )
        offset = (page - 1) * page_size
        rows = all_rows[offset : offset + page_size]
    else:
        if sort == "created_desc":
            order_clauses = (Goal.created_at.desc(), Goal.id.desc())
        elif sort == "target_date_asc":
            order_clauses = (
                Goal.target_date.is_(None).asc(),
                Goal.target_date.asc(),
                Goal.id.desc(),
            )
        elif sort == "priority_desc":
            priority_rank = case(
                {"high": 3, "medium": 2, "low": 1}, value=Goal.priority, else_=0
            )
            order_clauses = (priority_rank.desc(), Goal.updated_at.desc(), Goal.id.desc())
        elif sort == "title_asc":
            order_clauses = (Goal.title.asc(), Goal.id.asc())
        else:
            order_clauses = (Goal.updated_at.desc(), Goal.id.desc())

        offset = (page - 1) * page_size
        rows = db.scalars(
            select(Goal)
            .where(*base_where)
            .order_by(*order_clauses)
            .offset(offset)
            .limit(page_size)
        ).all()
        goal_ids = [g.id for g in rows]
        m_totals, m_completed = _compute_milestone_counts(db, user.id, goal_ids)

    goal_ids = [g.id for g in rows]
    t_counts, h_counts = _compute_linked_counts(db, user.id, goal_ids)

    items = [
        _to_goal_out(
            g,
            milestones_total=m_totals.get(g.id, 0),
            milestones_completed=m_completed.get(g.id, 0),
            linked_tasks_count=t_counts.get(g.id, 0),
            linked_habits_count=h_counts.get(g.id, 0),
        )
        for g in rows
    ]
    total_pages = max(1, math.ceil(total / page_size))
    return GoalListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


def get_goal_detail(db: Session, *, user: User, goal_id: int) -> GoalDetailOut:
    goal = _get_user_goal(db, user.id, goal_id)
    milestones = db.scalars(
        select(GoalMilestone)
        .where(GoalMilestone.goal_id == goal.id, GoalMilestone.user_id == user.id)
        .order_by(GoalMilestone.sort_order.asc(), GoalMilestone.id.asc())
    ).all()
    linked_tasks = db.scalars(
        select(Task)
        .where(Task.goal_id == goal.id, Task.user_id == user.id)
        .order_by(Task.due_date.is_(None).asc(), Task.due_date.asc(), Task.id.desc())
    ).all()
    linked_habits = db.scalars(
        select(Habit)
        .where(Habit.goal_id == goal.id, Habit.user_id == user.id)
        .order_by(Habit.created_at.asc(), Habit.id.asc())
    ).all()

    m_total = len(milestones)
    m_completed = sum(1 for m in milestones if m.is_completed)
    base = _to_goal_out(
        goal,
        milestones_total=m_total,
        milestones_completed=m_completed,
        linked_tasks_count=len(linked_tasks),
        linked_habits_count=len(linked_habits),
    )
    return GoalDetailOut(
        **base.model_dump(),
        milestones=[GoalMilestoneOut.model_validate(m) for m in milestones],
        linked_tasks=[
            LinkedTaskSummaryOut(
                id=t.id,
                title=t.title,
                status=t.status,
                priority=t.priority,
                due_date=t.due_date,
            )
            for t in linked_tasks
        ],
        linked_habits=[
            LinkedHabitSummaryOut(
                id=h.id,
                title=h.title,
                frequency_type=h.frequency_type,
                color=h.color,
                is_archived=h.is_archived,
            )
            for h in linked_habits
        ],
    )


def update_goal(
    db: Session, *, user: User, goal_id: int, payload: GoalUpdate
) -> GoalOut:
    goal = _get_user_goal(db, user.id, goal_id, lock=True)
    updates = payload.model_dump(exclude_unset=True)

    next_start = updates.get("start_date", goal.start_date)
    next_target = updates.get("target_date", goal.target_date)
    if next_start is not None and next_target is not None and next_target < next_start:
        raise AppException(
            code="INVALID_DATE_RANGE",
            message="target_date cannot be earlier than start_date.",
            status_code=422,
        )

    previous_status = goal.status
    next_status = updates.get("status", previous_status)

    for field, value in updates.items():
        setattr(goal, field, value)

    if next_status == "completed" and previous_status != "completed":
        goal.completed_at = get_user_today(user)
    elif previous_status == "completed" and next_status != "completed":
        goal.completed_at = None

    try:
        db.flush()
        garden_award = None
        if next_status == "completed" and previous_status != "completed":
            garden_award = _award_goal_completion(db, user_id=user.id, goal=goal)
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(goal)
    m_totals, m_completed = _compute_milestone_counts(db, user.id, [goal.id])
    t_counts, h_counts = _compute_linked_counts(db, user.id, [goal.id])
    return _to_goal_out(
        goal,
        milestones_total=m_totals.get(goal.id, 0),
        milestones_completed=m_completed.get(goal.id, 0),
        linked_tasks_count=t_counts.get(goal.id, 0),
        linked_habits_count=h_counts.get(goal.id, 0),
        garden_award=garden_award,
    )


def complete_goal(db: Session, *, user: User, goal_id: int) -> GoalOut:
    goal = _get_user_goal(db, user.id, goal_id, lock=True)
    garden_award = None

    if goal.status != "completed":
        goal.status = "completed"
        goal.completed_at = get_user_today(user)
        try:
            db.flush()
            garden_award = _award_goal_completion(db, user_id=user.id, goal=goal)
            db.commit()
        except Exception:
            db.rollback()
            raise
        db.refresh(goal)

    m_totals, m_completed = _compute_milestone_counts(db, user.id, [goal.id])
    t_counts, h_counts = _compute_linked_counts(db, user.id, [goal.id])
    return _to_goal_out(
        goal,
        milestones_total=m_totals.get(goal.id, 0),
        milestones_completed=m_completed.get(goal.id, 0),
        linked_tasks_count=t_counts.get(goal.id, 0),
        linked_habits_count=h_counts.get(goal.id, 0),
        garden_award=garden_award,
    )


def reopen_goal(db: Session, *, user: User, goal_id: int) -> GoalOut:
    goal = _get_user_goal(db, user.id, goal_id, lock=True)
    if goal.status != "active" or goal.completed_at is not None:
        goal.status = "active"
        goal.completed_at = None
        db.commit()
        db.refresh(goal)

    m_totals, m_completed = _compute_milestone_counts(db, user.id, [goal.id])
    t_counts, h_counts = _compute_linked_counts(db, user.id, [goal.id])
    return _to_goal_out(
        goal,
        milestones_total=m_totals.get(goal.id, 0),
        milestones_completed=m_completed.get(goal.id, 0),
        linked_tasks_count=t_counts.get(goal.id, 0),
        linked_habits_count=h_counts.get(goal.id, 0),
    )


def archive_goal(db: Session, *, user: User, goal_id: int) -> GoalOut:
    goal = _get_user_goal(db, user.id, goal_id, lock=True)
    if goal.archived_at is None:
        goal.archived_at = utc_now_naive()
        db.commit()
        db.refresh(goal)

    m_totals, m_completed = _compute_milestone_counts(db, user.id, [goal.id])
    t_counts, h_counts = _compute_linked_counts(db, user.id, [goal.id])
    return _to_goal_out(
        goal,
        milestones_total=m_totals.get(goal.id, 0),
        milestones_completed=m_completed.get(goal.id, 0),
        linked_tasks_count=t_counts.get(goal.id, 0),
        linked_habits_count=h_counts.get(goal.id, 0),
    )


def restore_goal(db: Session, *, user: User, goal_id: int) -> GoalOut:
    goal = _get_user_goal(db, user.id, goal_id, lock=True)
    if goal.archived_at is not None:
        goal.archived_at = None
        db.commit()
        db.refresh(goal)

    m_totals, m_completed = _compute_milestone_counts(db, user.id, [goal.id])
    t_counts, h_counts = _compute_linked_counts(db, user.id, [goal.id])
    return _to_goal_out(
        goal,
        milestones_total=m_totals.get(goal.id, 0),
        milestones_completed=m_completed.get(goal.id, 0),
        linked_tasks_count=t_counts.get(goal.id, 0),
        linked_habits_count=h_counts.get(goal.id, 0),
    )


def delete_goal(db: Session, *, user: User, goal_id: int) -> None:
    goal = _get_user_goal(db, user.id, goal_id, lock=True)
    db.delete(goal)
    db.commit()


def create_milestone(
    db: Session, *, user: User, goal_id: int, payload: GoalMilestoneCreate
) -> GoalMilestoneOut:
    goal = _get_user_goal(db, user.id, goal_id, lock=True)
    if payload.sort_order is None:
        max_pos = db.scalar(
            select(func.max(GoalMilestone.sort_order)).where(
                GoalMilestone.goal_id == goal.id,
                GoalMilestone.user_id == user.id,
            )
        )
        next_sort_order = 0 if max_pos is None else int(max_pos) + 1
    else:
        next_sort_order = payload.sort_order

    milestone = GoalMilestone(
        user_id=user.id,
        goal_id=goal.id,
        title=payload.title,
        due_date=payload.due_date,
        sort_order=next_sort_order,
    )
    db.add(milestone)
    db.commit()
    db.refresh(milestone)
    return GoalMilestoneOut.model_validate(milestone)


def update_milestone(
    db: Session,
    *,
    user: User,
    goal_id: int,
    milestone_id: int,
    payload: GoalMilestoneUpdate,
) -> GoalMilestoneOut:
    goal = _get_user_goal(db, user.id, goal_id, lock=True)
    milestone = _get_user_milestone(db, user.id, goal.id, milestone_id)
    updates = payload.model_dump(exclude_unset=True)

    was_completed = milestone.is_completed
    for field, value in updates.items():
        setattr(milestone, field, value)

    if "is_completed" in updates:
        if milestone.is_completed and not was_completed:
            milestone.completed_at = utc_now_naive()
        elif not milestone.is_completed:
            milestone.completed_at = None

    db.commit()
    db.refresh(milestone)
    return GoalMilestoneOut.model_validate(milestone)


def delete_milestone(
    db: Session, *, user: User, goal_id: int, milestone_id: int
) -> None:
    goal = _get_user_goal(db, user.id, goal_id, lock=True)
    milestone = _get_user_milestone(db, user.id, goal.id, milestone_id)
    db.delete(milestone)
    db.commit()


def reorder_milestones(
    db: Session,
    *,
    user: User,
    goal_id: int,
    payload: MilestoneReorderRequest,
) -> list[GoalMilestoneOut]:
    goal = _get_user_goal(db, user.id, goal_id, lock=True)
    milestones = db.scalars(
        select(GoalMilestone)
        .where(GoalMilestone.goal_id == goal.id, GoalMilestone.user_id == user.id)
        .order_by(GoalMilestone.sort_order.asc(), GoalMilestone.id.asc())
    ).all()
    by_id = {m.id: m for m in milestones}

    if set(payload.milestone_ids) != set(by_id.keys()) or len(payload.milestone_ids) != len(by_id):
        raise AppException(
            code="INVALID_MILESTONE_ORDER",
            message="milestone_ids must match the goal's existing milestones.",
            status_code=422,
        )

    for idx, mid in enumerate(payload.milestone_ids):
        by_id[mid].sort_order = idx

    db.commit()
    ordered = [by_id[mid] for mid in payload.milestone_ids]
    for m in ordered:
        db.refresh(m)
    return [GoalMilestoneOut.model_validate(m) for m in ordered]


def get_goals_summary(db: Session, *, user: User) -> GoalsSummaryOut:
    goals = db.scalars(select(Goal).where(Goal.user_id == user.id)).all()
    vision_count = int(
        db.scalar(
            select(func.count(VisionBoardItem.id)).where(
                VisionBoardItem.user_id == user.id
            )
        )
        or 0
    )

    active_goals = [g for g in goals if g.archived_at is None and g.status == "active"]
    completed_goals = [
        g for g in goals if g.archived_at is None and g.status == "completed"
    ]
    archived_goals = [g for g in goals if g.archived_at is not None]

    active_ids = [g.id for g in active_goals]
    m_totals, m_completed = _compute_milestone_counts(db, user.id, active_ids)
    active_progress = {
        g.id: _compute_progress_pct(g, m_totals.get(g.id, 0), m_completed.get(g.id, 0))
        for g in active_goals
    }

    avg_progress = (
        round(sum(active_progress.values()) / len(active_goals))
        if active_goals
        else 0
    )

    dated_active = [g for g in active_goals if g.target_date is not None]
    dated_active.sort(key=lambda g: (g.target_date, g.id))
    next_goal = dated_active[0] if dated_active else None

    return GoalsSummaryOut(
        total_goals=len(goals),
        active_goals=len(active_goals),
        completed_goals=len(completed_goals),
        archived_goals=len(archived_goals),
        vision_board_items=vision_count,
        average_active_progress_pct=avg_progress,
        next_target_goal=(
            GoalSummaryPreviewOut(
                id=next_goal.id,
                title=next_goal.title,
                progress_pct=active_progress[next_goal.id],
                target_date=next_goal.target_date,
                horizon=next_goal.horizon,
            )
            if next_goal is not None
            else None
        ),
    )
