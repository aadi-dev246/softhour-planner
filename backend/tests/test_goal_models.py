from datetime import date, datetime, timezone

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, OperationalError

from app.core.security import hash_password
from app.models.goal import Goal, GoalMilestone, VisionBoardItem
from app.models.habit import Habit
from app.models.task import Task
from app.models.user import User


def _create_user(db_session, email: str) -> User:
    user = User(
        display_name="Goal Builder",
        email=email,
        password_hash=hash_password("Password123!"),
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def test_goal_milestone_vision_creation_archive_and_no_auto_complete(db_session):
    user = _create_user(db_session, "goal1@example.com")

    goal = Goal(
        user_id=user.id,
        title="Run a Half Marathon",
        description="Build steady endurance",
        horizon="yearly",
        category="Health",
        priority="high",
        progress_mode="manual",
        manual_progress_pct=100,  # 100% progress must NOT auto-complete
        cover_image_url="https://example.com/run.jpg",
        start_date=date(2026, 1, 1),
        target_date=date(2026, 12, 31),
    )
    db_session.add(goal)
    db_session.commit()
    db_session.refresh(goal)

    assert goal.status == "active"
    assert goal.completed_at is None

    ms = GoalMilestone(
        user_id=user.id,
        goal_id=goal.id,
        title="Complete 10k race",
        due_date=date(2026, 6, 1),
        sort_order=1,
    )
    card = VisionBoardItem(
        user_id=user.id,
        goal_id=goal.id,
        title="Finish Line Calm",
        affirmation="One steady mile at a time.",
        image_url="https://example.com/finish.jpg",
        theme_group="Health",
        position=0,
    )
    db_session.add_all([ms, card])
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(goal)

    assert len(user.goals) == 1
    assert len(user.vision_board_items) == 1
    assert len(goal.milestones) == 1

    # Archive & restore preserves completed/active status via archived_at
    goal.status = "completed"
    goal.completed_at = date(2026, 11, 1)
    goal.archived_at = datetime(2026, 12, 1, 10, 0, 0)
    db_session.commit()
    db_session.refresh(goal)
    assert goal.status == "completed"
    assert goal.archived_at is not None

    goal.archived_at = None
    db_session.commit()
    db_session.refresh(goal)
    assert goal.status == "completed"
    assert goal.archived_at is None


def test_goal_composite_fk_constraints_and_cross_user_rejection(db_session):
    alice = _create_user(db_session, "alice.goal@example.com")
    bob = _create_user(db_session, "bob.goal@example.com")

    alice_goal = Goal(user_id=alice.id, title="Alice Goal")
    db_session.add(alice_goal)
    db_session.commit()

    # Composite FK rejects Bob creating a milestone on Alice's goal
    with pytest.raises(IntegrityError):
        db_session.add(
            GoalMilestone(
                user_id=bob.id,
                goal_id=alice_goal.id,
                title="Hijack milestone",
            )
        )
        db_session.commit()
    db_session.rollback()

    # Check constraint: manual_progress_pct <= 100
    with pytest.raises(OperationalError, match="ck_goals_manual_progress_pct"):
        db_session.add(
            Goal(user_id=alice.id, title="Over 100", manual_progress_pct=101)
        )
        db_session.commit()
    db_session.rollback()

    # Check constraint: target_date >= start_date
    with pytest.raises(OperationalError, match="ck_goals_date_order"):
        db_session.add(
            Goal(
                user_id=alice.id,
                title="Backwards Dates",
                start_date=date(2026, 12, 10),
                target_date=date(2026, 12, 1),
            )
        )
        db_session.commit()
    db_session.rollback()


def test_goal_deletion_cascades_milestones_and_sets_null_on_tasks_habits_vision(db_session):
    user = _create_user(db_session, "cascade.goal@example.com")

    goal = Goal(user_id=user.id, title="Learn Piano")
    db_session.add(goal)
    db_session.commit()

    ms = GoalMilestone(user_id=user.id, goal_id=goal.id, title="Play first piece")
    task = Task(user_id=user.id, goal_id=goal.id, title="Buy sheet music")
    habit = Habit(user_id=user.id, goal_id=goal.id, title="Practice 20m")
    vision = VisionBoardItem(user_id=user.id, goal_id=goal.id, title="Grand Piano")
    db_session.add_all([ms, task, habit, vision])
    db_session.commit()

    gid, tid, hid, vid = goal.id, task.id, habit.id, vision.id

    db_session.delete(goal)
    db_session.commit()

    # Milestones cascade-deleted
    assert db_session.scalars(select(GoalMilestone).where(GoalMilestone.goal_id == gid)).all() == []

    # Linked Task, Habit, and VisionBoardItem remain intact with goal_id = None
    db_session.expire_all()
    task_after = db_session.scalar(select(Task).where(Task.id == tid))
    habit_after = db_session.scalar(select(Habit).where(Habit.id == hid))
    vision_after = db_session.scalar(select(VisionBoardItem).where(VisionBoardItem.id == vid))

    assert task_after is not None and task_after.goal_id is None
    assert habit_after is not None and habit_after.goal_id is None
    assert vision_after is not None and vision_after.goal_id is None
