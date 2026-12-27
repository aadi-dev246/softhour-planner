from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app.db.seed import seed_catalogs
from app.models.garden import GardenPointEvent, GardenProfile, UserAchievement
from app.models.goal import Goal, GoalMilestone
from app.models.user import User
from app.services import garden_service, goal_service


def _auth_headers(client, email="goals@example.com"):
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": "Goal User", "email": email, "password": "Password123"},
    )
    assert resp.status_code == 201
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}, resp.json()["user"]["id"]


def test_goals_crud_filters_search_sort_pagination_and_isolation(client, db_session):
    seed_catalogs(db_session)
    headers_a, _ = _auth_headers(client, email="goals.crud.a@example.com")
    headers_b, _ = _auth_headers(client, email="goals.crud.b@example.com")

    # Reject unsafe cover_image_url
    for bad_url in ("javascript:alert(1)", "data:text/html,hi", "file:///etc/passwd", "not-a-url"):
        bad = client.post(
            "/api/v1/goals",
            headers=headers_a,
            json={"title": "Bad Cover", "cover_image_url": bad_url},
        )
        assert bad.status_code == 422

    # Reject inverted dates
    bad_dates = client.post(
        "/api/v1/goals",
        headers=headers_a,
        json={"title": "Bad Dates", "start_date": "2026-06-10", "target_date": "2026-06-01"},
    )
    assert bad_dates.status_code == 422

    g1 = client.post(
        "/api/v1/goals",
        headers=headers_a,
        json={
            "title": "Run Half Marathon",
            "description": "Train 3x a week",
            "category": "Health",
            "horizon": "short_term",
            "priority": "high",
            "progress_mode": "manual",
            "manual_progress_pct": 40,
            "start_date": "2026-01-01",
            "target_date": "2026-05-01",
            "cover_image_url": "https://example.com/run.jpg",
        },
    )
    assert g1.status_code == 201
    g1_data = g1.json()
    assert g1_data["progress_pct"] == 40
    assert g1_data["status"] == "active"

    g2 = client.post(
        "/api/v1/goals",
        headers=headers_a,
        json={
            "title": "Learn Piano",
            "category": "Creative",
            "horizon": "yearly",
            "priority": "low",
            "target_date": "2026-12-31",
        },
    )
    assert g2.status_code == 201

    # Filter & search
    listed = client.get(
        "/api/v1/goals?horizon=short_term&category=Health&q=Marathon",
        headers=headers_a,
    )
    assert listed.status_code == 200
    assert listed.json()["total"] == 1
    assert listed.json()["items"][0]["id"] == g1_data["id"]

    # Pagination
    paged = client.get("/api/v1/goals?page=1&page_size=1&sort=title_asc", headers=headers_a)
    assert paged.status_code == 200
    assert paged.json()["total"] == 2
    assert paged.json()["total_pages"] == 2
    assert paged.json()["items"][0]["title"] == "Learn Piano"

    # Cross-user isolation
    gid = g1_data["id"]
    assert client.get(f"/api/v1/goals/{gid}", headers=headers_b).status_code == 404
    assert client.patch(f"/api/v1/goals/{gid}", headers=headers_b, json={"title": "Hijack"}).status_code == 404
    assert client.delete(f"/api/v1/goals/{gid}", headers=headers_b).status_code == 404
    assert client.post(f"/api/v1/goals/{gid}/complete", headers=headers_b).status_code == 404
    assert client.post(f"/api/v1/goals/{gid}/archive", headers=headers_b).status_code == 404

    # Update & delete
    upd = client.patch(
        f"/api/v1/goals/{gid}",
        headers=headers_a,
        json={"manual_progress_pct": 55},
    )
    assert upd.status_code == 200
    assert upd.json()["progress_pct"] == 55

    assert client.delete(f"/api/v1/goals/{g2.json()['id']}", headers=headers_a).status_code == 204
    assert client.get(f"/api/v1/goals/{g2.json()['id']}", headers=headers_a).status_code == 404


def test_goals_archive_restore_preserves_status_and_no_points(client, db_session):
    seed_catalogs(db_session)
    headers, _ = _auth_headers(client, email="goals.archive@example.com")

    active_goal = client.post(
        "/api/v1/goals", headers=headers, json={"title": "Active Goal"}
    ).json()
    completed_goal = client.post(
        "/api/v1/goals",
        headers=headers,
        json={"title": "Done Goal", "status": "completed"},
    ).json()
    points_before = client.get("/api/v1/garden", headers=headers).json()["total_points"]

    arch_active = client.post(f"/api/v1/goals/{active_goal['id']}/archive", headers=headers).json()
    assert arch_active["is_archived"] is True
    assert arch_active["status"] == "active"

    arch_done = client.post(f"/api/v1/goals/{completed_goal['id']}/archive", headers=headers).json()
    assert arch_done["is_archived"] is True
    assert arch_done["status"] == "completed"
    assert arch_done["completed_at"] is not None

    # Default list excludes archived; archived_only lists them
    assert client.get("/api/v1/goals", headers=headers).json()["total"] == 0
    assert client.get("/api/v1/goals?archived_only=true", headers=headers).json()["total"] == 2
    assert client.get("/api/v1/goals?include_archived=true", headers=headers).json()["total"] == 2

    rest_active = client.post(f"/api/v1/goals/{active_goal['id']}/restore", headers=headers).json()
    assert rest_active["is_archived"] is False
    assert rest_active["status"] == "active"

    rest_done = client.post(f"/api/v1/goals/{completed_goal['id']}/restore", headers=headers).json()
    assert rest_done["is_archived"] is False
    assert rest_done["status"] == "completed"

    points_after = client.get("/api/v1/garden", headers=headers).json()["total_points"]
    assert points_after == points_before


def test_goal_milestones_progress_and_no_auto_complete(client, db_session):
    seed_catalogs(db_session)
    headers_a, _ = _auth_headers(client, email="goals.mile.a@example.com")
    headers_b, _ = _auth_headers(client, email="goals.mile.b@example.com")

    goal = client.post(
        "/api/v1/goals",
        headers=headers_a,
        json={
            "title": "Ship Portfolio",
            "progress_mode": "milestones",
            "manual_progress_pct": 25,
        },
    ).json()
    gid = goal["id"]
    assert goal["progress_pct"] == 0

    m1 = client.post(f"/api/v1/goals/{gid}/milestones", headers=headers_a, json={"title": "Design"}).json()
    m2 = client.post(f"/api/v1/goals/{gid}/milestones", headers=headers_a, json={"title": "Build"}).json()
    m3 = client.post(f"/api/v1/goals/{gid}/milestones", headers=headers_a, json={"title": "Deploy"}).json()

    # Complete 1/3 -> 33%
    assert client.patch(
        f"/api/v1/goals/{gid}/milestones/{m1['id']}",
        headers=headers_a,
        json={"is_completed": True},
    ).status_code == 200
    assert client.get(f"/api/v1/goals/{gid}", headers=headers_a).json()["progress_pct"] == 33

    # Complete 3/3 -> 100%, must NOT auto-complete goal
    client.patch(f"/api/v1/goals/{gid}/milestones/{m2['id']}", headers=headers_a, json={"is_completed": True})
    client.patch(f"/api/v1/goals/{gid}/milestones/{m3['id']}", headers=headers_a, json={"is_completed": True})
    detail = client.get(f"/api/v1/goals/{gid}", headers=headers_a).json()
    assert detail["progress_pct"] == 100
    assert detail["status"] == "active"

    # Milestones never award Garden Points
    assert client.get("/api/v1/garden", headers=headers_a).json()["total_points"] == 0

    # Reorder milestones
    reordered = client.patch(
        f"/api/v1/goals/{gid}/milestones/reorder",
        headers=headers_a,
        json={"milestone_ids": [m3["id"], m1["id"], m2["id"]]},
    )
    assert reordered.status_code == 200
    assert [m["id"] for m in reordered.json()] == [m3["id"], m1["id"], m2["id"]]

    # Invalid reorder rejected
    assert client.patch(
        f"/api/v1/goals/{gid}/milestones/reorder",
        headers=headers_a,
        json={"milestone_ids": [m3["id"], m1["id"]]},
    ).status_code == 422

    # Cross-user milestone isolation
    assert client.post(
        f"/api/v1/goals/{gid}/milestones", headers=headers_b, json={"title": "Sneaky"}
    ).status_code == 404

    # Reopen m1 & delete m3 -> 1/2 = 50%
    client.patch(f"/api/v1/goals/{gid}/milestones/{m1['id']}", headers=headers_a, json={"is_completed": False})
    assert client.delete(f"/api/v1/goals/{gid}/milestones/{m3['id']}", headers=headers_a).status_code == 204
    assert client.get(f"/api/v1/goals/{gid}", headers=headers_a).json()["progress_pct"] == 50

    # Switching back to manual mode uses manual_progress_pct
    switched = client.patch(
        f"/api/v1/goals/{gid}", headers=headers_a, json={"progress_mode": "manual"}
    ).json()
    assert switched["progress_pct"] == 25


def test_goal_completion_garden_rewards_idempotency_and_summary(client, db_session):
    seed_catalogs(db_session)
    headers, _ = _auth_headers(client, email="goals.reward@example.com")

    g1 = client.post(
        "/api/v1/goals",
        headers=headers,
        json={"title": "First Goal", "target_date": "2026-08-01", "progress_mode": "manual", "manual_progress_pct": 80},
    ).json()
    g2 = client.post(
        "/api/v1/goals",
        headers=headers,
        json={"title": "Second Goal", "target_date": "2026-07-01", "progress_mode": "manual", "manual_progress_pct": 50},
    ).json()

    # Complete g1 -> +30 GP + first-seed (+10 GP) + dream-builder (+20 GP) = 60 GP
    comp1 = client.post(f"/api/v1/goals/{g1['id']}/complete", headers=headers)
    assert comp1.status_code == 200
    c1_data = comp1.json()
    assert c1_data["status"] == "completed"
    assert c1_data["garden_award"]["points_awarded"] == 60
    assert "dream-builder" in c1_data["garden_award"]["newly_unlocked_achievements"]

    # Repeated complete does not duplicate GP
    comp1_again = client.post(f"/api/v1/goals/{g1['id']}/complete", headers=headers).json()
    assert comp1_again["garden_award"] is None

    # Reopen and complete again does not duplicate GP
    reopen = client.post(f"/api/v1/goals/{g1['id']}/reopen", headers=headers).json()
    assert reopen["status"] == "active"
    assert reopen["completed_at"] is None
    comp1_re = client.post(f"/api/v1/goals/{g1['id']}/complete", headers=headers).json()
    assert comp1_re["garden_award"]["points_awarded"] == 0

    # Summary check
    summary = client.get("/api/v1/goals/summary", headers=headers).json()
    assert summary["total_goals"] == 2
    assert summary["active_goals"] == 1
    assert summary["completed_goals"] == 1
    assert summary["archived_goals"] == 0
    assert summary["average_active_progress_pct"] == 50
    assert summary["next_target_goal"]["id"] == g2["id"]


def test_goal_concurrent_completion_and_rollback_integrity(
    client, db_session, monkeypatch, test_engine
):
    seed_catalogs(db_session)
    headers, uid = _auth_headers(client, email="goals.conc@example.com")

    goal = client.post("/api/v1/goals", headers=headers, json={"title": "Race Goal"}).json()
    gid = goal["id"]
    db_session.commit()

    SessionLocal = sessionmaker(
        bind=test_engine, autocommit=False, autoflush=False, expire_on_commit=False
    )

    def _complete_worker(_):
        with SessionLocal() as session:
            user = session.scalar(select(User).where(User.id == uid))
            out = goal_service.complete_goal(session, user=user, goal_id=gid)
            return out.garden_award.points_awarded if out.garden_award else 0

    with ThreadPoolExecutor(max_workers=2) as pool:
        awarded = list(pool.map(_complete_worker, range(2)))

    assert sorted(awarded) == [0, 60]
    with SessionLocal() as s:
        events = s.scalars(
            select(GardenPointEvent).where(
                GardenPointEvent.user_id == uid,
                GardenPointEvent.event_key == f"goal_complete:{gid}",
            )
        ).all()
        assert len(events) == 1
        profile = s.scalar(select(GardenProfile).where(GardenProfile.user_id == uid))
        assert profile.total_points == 60  # 30 goal + 10 first-seed + 20 dream-builder
        achs = s.scalars(select(UserAchievement).where(UserAchievement.user_id == uid)).all()
        assert len(achs) == 2

    # Rollback test when reward engine fails
    g_fail = client.post("/api/v1/goals", headers=headers, json={"title": "Fail Reward Goal"}).json()

    def _boom(*args, **kwargs):
        raise RuntimeError("Simulated reward failure")

    monkeypatch.setattr(garden_service, "award_points", _boom)

    with pytest.raises(RuntimeError):
        user_obj = db_session.scalar(select(User).where(User.id == uid))
        goal_service.complete_goal(db_session, user=user_obj, goal_id=g_fail["id"])

    db_session.expire_all()
    refetched = db_session.scalar(select(Goal).where(Goal.id == g_fail["id"]))
    assert refetched.status == "active"
    assert refetched.completed_at is None


def test_vision_board_crud_urls_reorder_and_goal_deletion_set_null(client, db_session):
    seed_catalogs(db_session)
    headers_a, _ = _auth_headers(client, email="vb.a@example.com")
    headers_b, _ = _auth_headers(client, email="vb.b@example.com")

    goal_a = client.post("/api/v1/goals", headers=headers_a, json={"title": "Studio"}).json()

    # Invalid image_url rejected
    assert client.post(
        "/api/v1/vision-board",
        headers=headers_a,
        json={"title": "Bad", "image_url": "javascript:alert(1)"},
    ).status_code == 422

    # Cross-user goal_id rejected
    assert client.post(
        "/api/v1/vision-board",
        headers=headers_b,
        json={"title": "Hijack", "image_url": "https://example.com/a.jpg", "goal_id": goal_a["id"]},
    ).status_code == 422

    v1 = client.post(
        "/api/v1/vision-board",
        headers=headers_a,
        json={
            "title": "Sunlit Desk",
            "affirmation": "Calm workspace",
            "image_url": "https://example.com/desk.jpg",
            "theme_group": "Workspace",
            "goal_id": goal_a["id"],
        },
    ).json()
    v2 = client.post(
        "/api/v1/vision-board",
        headers=headers_a,
        json={
            "title": "Garden Path",
            "image_url": "https://example.com/path.jpg",
            "theme_group": "Nature",
        },
    ).json()

    assert v1["goal_title"] == "Studio"
    assert client.get(f"/api/v1/vision-board?goal_id={goal_a['id']}", headers=headers_a).json()["total"] == 1

    # Reorder
    reordered = client.patch(
        "/api/v1/vision-board/reorder",
        headers=headers_a,
        json={"item_ids": [v2["id"], v1["id"]]},
    )
    assert reordered.status_code == 200
    assert [i["id"] for i in reordered.json()] == [v2["id"], v1["id"]]

    # Cross-user isolation
    assert client.patch(
        f"/api/v1/vision-board/{v1['id']}", headers=headers_b, json={"title": "X"}
    ).status_code == 404
    assert client.delete(f"/api/v1/vision-board/{v1['id']}", headers=headers_b).status_code == 404

    # Deleting goal preserves vision board item with goal_id = None
    assert client.delete(f"/api/v1/goals/{goal_a['id']}", headers=headers_a).status_code == 204
    items = client.get("/api/v1/vision-board", headers=headers_a).json()["items"]
    v1_after = next(i for i in items if i["id"] == v1["id"])
    assert v1_after["goal_id"] is None
    assert v1_after["goal_title"] is None


def test_task_and_habit_goal_associations_and_isolation(client, db_session):
    seed_catalogs(db_session)
    headers_a, _ = _auth_headers(client, email="link.a@example.com")
    headers_b, _ = _auth_headers(client, email="link.b@example.com")

    goal_a = client.post("/api/v1/goals", headers=headers_a, json={"title": "Fitness"}).json()
    goal_b = client.post("/api/v1/goals", headers=headers_b, json={"title": "Other"}).json()

    # Create task & habit linked to goal_a
    task = client.post(
        "/api/v1/tasks",
        headers=headers_a,
        json={"title": "Morning stretch", "goal_id": goal_a["id"]},
    )
    assert task.status_code == 201
    assert task.json()["goal_id"] == goal_a["id"]

    habit = client.post(
        "/api/v1/habits",
        headers=headers_a,
        json={"title": "Walk 20 min", "goal_id": goal_a["id"]},
    )
    assert habit.status_code == 201
    assert habit.json()["goal_id"] == goal_a["id"]

    # Goal detail reflects linked task and habit
    detail = client.get(f"/api/v1/goals/{goal_a['id']}", headers=headers_a).json()
    assert detail["linked_tasks_count"] == 1
    assert detail["linked_habits_count"] == 1
    assert detail["linked_tasks"][0]["id"] == task.json()["id"]
    assert detail["linked_habits"][0]["id"] == habit.json()["id"]

    # Cross-user goal linking rejected
    assert client.post(
        "/api/v1/tasks",
        headers=headers_a,
        json={"title": "Bad link", "goal_id": goal_b["id"]},
    ).status_code == 422
    assert client.post(
        "/api/v1/habits",
        headers=headers_a,
        json={"title": "Bad link", "goal_id": goal_b["id"]},
    ).status_code == 422

    # Unlink habit & re-link
    unlinked_h = client.patch(
        f"/api/v1/habits/{habit.json()['id']}",
        headers=headers_a,
        json={"goal_id": None},
    )
    assert unlinked_h.status_code == 200
    assert unlinked_h.json()["goal_id"] is None
    relinked_h = client.patch(
        f"/api/v1/habits/{habit.json()['id']}",
        headers=headers_a,
        json={"goal_id": goal_a["id"]},
    )
    assert relinked_h.json()["goal_id"] == goal_a["id"]

    # Deleting goal preserves task and habit with goal_id = None
    assert client.delete(f"/api/v1/goals/{goal_a['id']}", headers=headers_a).status_code == 204
    tasks = client.get("/api/v1/tasks", headers=headers_a).json()
    habits = client.get("/api/v1/habits", headers=headers_a).json()
    assert tasks[0]["id"] == task.json()["id"]
    assert tasks[0]["goal_id"] is None
    assert habits[0]["id"] == habit.json()["id"]
    assert habits[0]["goal_id"] is None


def test_nested_milestone_ownership_across_goals_and_users(client, db_session):
    seed_catalogs(db_session)
    headers_a, _ = _auth_headers(client, email="ms.own.a@example.com")
    headers_b, _ = _auth_headers(client, email="ms.own.b@example.com")

    goal_a1 = client.post("/api/v1/goals", headers=headers_a, json={"title": "A1"}).json()
    goal_a2 = client.post("/api/v1/goals", headers=headers_a, json={"title": "A2"}).json()
    goal_b = client.post("/api/v1/goals", headers=headers_b, json={"title": "B1"}).json()

    ms_a1 = client.post(
        f"/api/v1/goals/{goal_a1['id']}/milestones",
        headers=headers_a,
        json={"title": "A1 Milestone"},
    ).json()
    ms_b = client.post(
        f"/api/v1/goals/{goal_b['id']}/milestones",
        headers=headers_b,
        json={"title": "B1 Milestone"},
    ).json()

    # User A attempts to PATCH/DELETE User B's milestone via User A's goal
    assert (
        client.patch(
            f"/api/v1/goals/{goal_a1['id']}/milestones/{ms_b['id']}",
            headers=headers_a,
            json={"title": "Hijacked B", "is_completed": True},
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"/api/v1/goals/{goal_a1['id']}/milestones/{ms_b['id']}",
            headers=headers_a,
        ).status_code
        == 404
    )

    # User A attempts to PATCH/DELETE User A's own milestone via a different User A goal
    assert (
        client.patch(
            f"/api/v1/goals/{goal_a2['id']}/milestones/{ms_a1['id']}",
            headers=headers_a,
            json={"title": "Wrong Parent", "is_completed": True},
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"/api/v1/goals/{goal_a2['id']}/milestones/{ms_a1['id']}",
            headers=headers_a,
        ).status_code
        == 404
    )

    # Verify persisted DB state for both milestones is untouched
    db_session.expire_all()
    persisted_a1 = db_session.scalar(select(GoalMilestone).where(GoalMilestone.id == ms_a1["id"]))
    persisted_b = db_session.scalar(select(GoalMilestone).where(GoalMilestone.id == ms_b["id"]))
    assert persisted_a1 is not None
    assert persisted_a1.title == "A1 Milestone"
    assert persisted_a1.is_completed is False
    assert persisted_a1.goal_id == goal_a1["id"]
    assert persisted_b is not None
    assert persisted_b.title == "B1 Milestone"
    assert persisted_b.is_completed is False
    assert persisted_b.goal_id == goal_b["id"]


def test_goal_deletion_preserves_immutable_garden_history(client, db_session):
    seed_catalogs(db_session)
    headers, uid = _auth_headers(client, email="goal.del.garden@example.com")

    goal = client.post("/api/v1/goals", headers=headers, json={"title": "Complete & Delete"}).json()
    gid = goal["id"]

    comp = client.post(f"/api/v1/goals/{gid}/complete", headers=headers)
    assert comp.status_code == 200
    assert comp.json()["status"] == "completed"

    db_session.expire_all()
    goal_event = db_session.scalar(
        select(GardenPointEvent).where(
            GardenPointEvent.user_id == uid,
            GardenPointEvent.event_key == f"goal_complete:{gid}",
        )
    )
    assert goal_event is not None
    assert goal_event.points == 30
    assert goal_event.source_type == "goal"

    ach_event = db_session.scalar(
        select(GardenPointEvent).where(
            GardenPointEvent.user_id == uid,
            GardenPointEvent.event_key == "achievement:dream-builder",
        )
    )
    assert ach_event is not None
    assert ach_event.points == 20

    user_ach = db_session.scalars(
        select(UserAchievement).where(UserAchievement.user_id == uid)
    ).all()
    assert len(user_ach) == 2  # first-seed (+10) + dream-builder (+20)

    profile_before = db_session.scalar(select(GardenProfile).where(GardenProfile.user_id == uid))
    assert profile_before.total_points == 60
    events_before = db_session.scalars(
        select(GardenPointEvent).where(GardenPointEvent.user_id == uid)
    ).all()

    # Delete the completed goal
    assert client.delete(f"/api/v1/goals/{gid}", headers=headers).status_code == 204

    db_session.expire_all()
    assert db_session.scalar(select(Goal).where(Goal.id == gid)) is None

    goal_event_after = db_session.scalar(
        select(GardenPointEvent).where(
            GardenPointEvent.user_id == uid,
            GardenPointEvent.event_key == f"goal_complete:{gid}",
        )
    )
    ach_event_after = db_session.scalar(
        select(GardenPointEvent).where(
            GardenPointEvent.user_id == uid,
            GardenPointEvent.event_key == "achievement:dream-builder",
        )
    )
    user_ach_after = db_session.scalars(
        select(UserAchievement).where(UserAchievement.user_id == uid)
    ).all()
    events_after = db_session.scalars(
        select(GardenPointEvent).where(GardenPointEvent.user_id == uid)
    ).all()
    profile_after = db_session.scalar(select(GardenProfile).where(GardenProfile.user_id == uid))

    assert goal_event_after is not None and goal_event_after.id == goal_event.id
    assert ach_event_after is not None and ach_event_after.id == ach_event.id
    assert len(user_ach_after) == len(user_ach)
    assert len(events_after) == len(events_before)
    assert profile_after.total_points == 60


def test_manual_progress_api_boundary_validation(client, db_session):
    seed_catalogs(db_session)
    headers, _ = _auth_headers(client, email="goal.bounds@example.com")

    # Creation bounds: -1 and 101 rejected; 0 and 100 accepted
    assert (
        client.post(
            "/api/v1/goals",
            headers=headers,
            json={"title": "Below 0", "progress_mode": "manual", "manual_progress_pct": -1},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/goals",
            headers=headers,
            json={"title": "Above 100", "progress_mode": "manual", "manual_progress_pct": 101},
        ).status_code
        == 422
    )

    g0 = client.post(
        "/api/v1/goals",
        headers=headers,
        json={"title": "At 0", "progress_mode": "manual", "manual_progress_pct": 0},
    )
    assert g0.status_code == 201
    assert g0.json()["manual_progress_pct"] == 0
    assert g0.json()["progress_pct"] == 0

    g100 = client.post(
        "/api/v1/goals",
        headers=headers,
        json={"title": "At 100", "progress_mode": "manual", "manual_progress_pct": 100},
    )
    assert g100.status_code == 201
    assert g100.json()["manual_progress_pct"] == 100
    assert g100.json()["progress_pct"] == 100
    assert g100.json()["status"] == "active"

    # Update bounds: invalid -1 and 101 rejected and do not overwrite persisted value (0)
    gid = g0.json()["id"]
    assert (
        client.patch(
            f"/api/v1/goals/{gid}",
            headers=headers,
            json={"manual_progress_pct": -1},
        ).status_code
        == 422
    )
    assert (
        client.patch(
            f"/api/v1/goals/{gid}",
            headers=headers,
            json={"manual_progress_pct": 101},
        ).status_code
        == 422
    )

    db_session.expire_all()
    persisted = db_session.scalar(select(Goal).where(Goal.id == gid))
    assert persisted is not None
    assert persisted.manual_progress_pct == 0

    # Valid update to 100 succeeds
    upd100 = client.patch(
        f"/api/v1/goals/{gid}",
        headers=headers,
        json={"manual_progress_pct": 100},
    )
    assert upd100.status_code == 200
    assert upd100.json()["manual_progress_pct"] == 100
