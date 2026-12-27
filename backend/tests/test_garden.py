from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker

from app.db.seed import seed_catalogs
from app.models.garden import (
    AchievementCatalog,
    GardenItemCatalog,
    GardenPointEvent,
    GardenProfile,
    UserAchievement,
    UserGardenItem,
)
from app.models.goal import Goal
from app.models.habit import Habit, HabitLog
from app.models.task import Task
from app.models.user import User
from app.schemas.garden import GardenItemPlacementUpdate
from app.services import garden_service


def _auth_headers(client, email="garden@example.com"):
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": "Garden User", "email": email, "password": "Password123"},
    )
    assert resp.status_code == 201
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}, resp.json()["user"]


def test_task_completion_reopen_and_achievement_bonus(client, db_session):
    seed_catalogs(db_session)
    headers, user = _auth_headers(client)

    task = client.post("/api/v1/tasks", headers=headers, json={"title": "Plant seed"}).json()
    tid = task["id"]

    # Completing first task awards +10 GP, which also triggers 'first-seed-planted' (+10 bonus) = 20 GP
    done1 = client.patch(f"/api/v1/tasks/{tid}", headers=headers, json={"status": "done"}).json()
    assert done1["garden_award"]["points_awarded"] == 20
    assert done1["garden_award"]["total_points"] == 20
    assert "first-seed-planted" in done1["garden_award"]["newly_unlocked_achievements"]
    assert "starter-acorn" in done1["garden_award"]["newly_unlocked_items"]

    # Reopen -> never deducts GP
    reopen = client.patch(f"/api/v1/tasks/{tid}", headers=headers, json={"status": "todo"}).json()
    assert reopen["garden_award"] is None

    # Recomplete same task -> 0 GP (task_complete:{tid} already awarded)
    done2 = client.patch(f"/api/v1/tasks/{tid}", headers=headers, json={"status": "done"}).json()
    assert done2["garden_award"]["points_awarded"] == 0
    assert done2["garden_award"]["total_points"] == 20

    # Verify ledger sum matches profile total_points
    ledger_sum = db_session.scalar(
        select(func.sum(GardenPointEvent.points)).where(GardenPointEvent.user_id == user["id"])
    )
    profile = db_session.scalar(select(GardenProfile).where(GardenProfile.user_id == user["id"]))
    assert int(ledger_sum) == profile.total_points == 20


def test_habit_target_eligibility_and_item_unlock_threshold(client, db_session):
    seed_catalogs(db_session)
    headers, user = _auth_headers(client, email="habitaward@example.com")

    habit = client.post(
        "/api/v1/habits",
        headers=headers,
        json={"title": "Hydrate", "target_per_day": 2},
    ).json()
    hid = habit["id"]

    # Below target -> 0 GP
    r1 = client.put(
        f"/api/v1/habits/{hid}/log",
        headers=headers,
        json={"date": "2026-12-20", "completed_count": 1},
    ).json()
    assert r1["is_completed"] is False
    assert r1["garden_award"] is None

    # At target -> +15 GP (+10 first-seed-planted bonus = 25 GP)
    r2 = client.put(
        f"/api/v1/habits/{hid}/log",
        headers=headers,
        json={"date": "2026-12-20", "completed_count": 2},
    ).json()
    assert r2["is_completed"] is True
    assert r2["garden_award"]["points_awarded"] == 25
    assert r2["garden_award"]["total_points"] == 25

    # Repeated identical log -> 0 GP
    r3 = client.put(
        f"/api/v1/habits/{hid}/log",
        headers=headers,
        json={"date": "2026-12-20", "completed_count": 2},
    ).json()
    assert r3["garden_award"] is None

    # Log two more days (+15 +15 = 55 GP) -> unlocks 'meadow-daisy' at 50 GP
    client.put(f"/api/v1/habits/{hid}/log", headers=headers, json={"date": "2026-12-21", "is_completed": True})
    r5 = client.put(f"/api/v1/habits/{hid}/log", headers=headers, json={"date": "2026-12-22", "is_completed": True}).json()
    assert r5["garden_award"]["total_points"] == 55
    assert "meadow-daisy" in r5["garden_award"]["newly_unlocked_items"]


def test_transaction_rollback_on_reward_failure(client, db_session, monkeypatch):
    headers, user = _auth_headers(client, email="rollback@example.com")
    task = client.post("/api/v1/tasks", headers=headers, json={"title": "Atomic check"}).json()
    tid = task["id"]

    def boom(*_args, **_kwargs):
        raise RuntimeError("Simulated reward failure")

    monkeypatch.setattr(garden_service, "award_points", boom)

    with pytest.raises(RuntimeError, match="Simulated reward failure"):
        client.patch(f"/api/v1/tasks/{tid}", headers=headers, json={"status": "done"})

    db_session.expire_all()
    persisted_task = db_session.scalar(select(Task).where(Task.id == tid))
    assert persisted_task.status == "todo"
    assert persisted_task.completed_at is None
    assert db_session.scalar(
        select(func.count(GardenPointEvent.id)).where(GardenPointEvent.user_id == user["id"])
    ) == 0


def test_concurrent_reward_requests_against_mysql_innodb(test_engine, db_session):
    seed_catalogs(db_session)
    user = User(email="concurrent@example.com", password_hash="hash", display_name="Concurrent")
    db_session.add(user)
    db_session.flush()
    db_session.add(GardenProfile(user_id=user.id, total_points=0, tree_stage=1))
    db_session.commit()
    uid = user.id

    SessionFactory = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)

    def worker(_idx: int) -> int:
        with SessionFactory() as session:
            award = garden_service.award_points(
                session,
                user_id=uid,
                source_type="task",
                source_id=1,
                event_key="task_complete:concurrent_1",
                points=10,
                description="Concurrent test",
            )
            session.commit()
            return award.points_awarded

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(worker, range(4)))

    # Exactly one worker awards 10 (+10 achievement bonus = 20); the rest award 0
    assert sum(results) == 20
    assert sorted(results) == [0, 0, 0, 20]

    db_session.expire_all()
    profile = db_session.scalar(select(GardenProfile).where(GardenProfile.user_id == uid))
    assert profile.total_points == 20


def test_garden_shake_rate_limit_and_item_placement_isolation(client, db_session):
    seed_catalogs(db_session)
    headers_a, _ = _auth_headers(client, email="shake.a@example.com")
    headers_b, _ = _auth_headers(client, email="shake.b@example.com")

    # Initial GET /garden unlocks starter-acorn (0 GP)
    garden = client.get("/api/v1/garden", headers=headers_a).json()
    assert garden["total_points"] == 0
    acorn = next(i for i in garden["catalog_items"] if i["slug"] == "starter-acorn")
    daisy = next(i for i in garden["catalog_items"] if i["slug"] == "meadow-daisy")

    # Shake awards 0 GP and rate-limits rapid repeat
    s1 = client.post("/api/v1/garden/shake", headers=headers_a)
    assert s1.status_code == 200
    assert s1.json()["total_points"] == 0

    s2 = client.post("/api/v1/garden/shake", headers=headers_a)
    assert s2.status_code == 429
    assert s2.json()["error"]["code"] == "RATE_LIMITED"

    # Placement of unlocked starter-acorn succeeds
    place = client.patch(
        f"/api/v1/garden/items/{acorn['id']}/placement",
        headers=headers_a,
        json={"is_placed": True, "slot_position": "left-1"},
    )
    assert place.status_code == 200
    assert place.json()["is_placed"] is True
    assert place.json()["slot_position"] == "left-1"

    # Locked item (meadow-daisy at 50 GP) -> 404
    locked = client.patch(
        f"/api/v1/garden/items/{daisy['id']}/placement",
        headers=headers_a,
        json={"is_placed": True, "slot_position": "right-1"},
    )
    assert locked.status_code == 404

    # Invalid slot position -> 422
    bad_slot = client.patch(
        f"/api/v1/garden/items/{acorn['id']}/placement",
        headers=headers_a,
        json={"is_placed": True, "slot_position": "invalid-slot"},
    )
    assert bad_slot.status_code == 422

    # Cross-user placement -> 404 (User B hasn't even initialized/unlocked User A's item)
    cross = client.patch(
        f"/api/v1/garden/items/{daisy['id']}/placement",
        headers=headers_b,
        json={"is_placed": True, "slot_position": "center"},
    )
    assert cross.status_code == 404


def test_garden_seasonal_preferences_and_isolation(client, db_session):
    seed_catalogs(db_session)
    headers_a, user_a = _auth_headers(client, email="season.a@example.com")
    headers_b, _ = _auth_headers(client, email="season.b@example.com")

    # Default is 'meadow'
    initial_a = client.get("/api/v1/garden", headers=headers_a).json()
    assert initial_a["season_theme"] == "meadow"

    for theme in ("spring", "summer", "autumn", "winter", "meadow"):
        upd = client.patch(
            "/api/v1/garden/preferences",
            headers=headers_a,
            json={"season_theme": theme},
        )
        assert upd.status_code == 200
        assert upd.json()["season_theme"] == theme
        assert client.get("/api/v1/garden", headers=headers_a).json()["season_theme"] == theme

    # Invalid theme rejected
    bad = client.patch(
        "/api/v1/garden/preferences",
        headers=headers_a,
        json={"season_theme": "monsoon"},
    )
    assert bad.status_code == 422

    # User B remains at default 'meadow'
    assert client.get("/api/v1/garden", headers=headers_b).json()["season_theme"] == "meadow"
    persisted_a = db_session.scalar(
        select(GardenProfile).where(GardenProfile.user_id == user_a["id"])
    )
    assert persisted_a.season_theme == "meadow"


def test_garden_slots_swap_replace_unplace_and_zero_gp(client, db_session):
    seed_catalogs(db_session)
    headers_a, user_a = _auth_headers(client, email="slots.a@example.com")
    headers_b, _ = _auth_headers(client, email="slots.b@example.com")

    # Grant enough GP (100) to unlock starter-acorn (0), meadow-daisy (50), mossy-stone (100)
    with db_session.begin_nested():
        garden_service.award_points(
            db_session,
            user_id=user_a["id"],
            source_type="task",
            source_id=1,
            event_key="seed-test:100",
            points=100,
            description="Test seed points",
        )
    db_session.commit()

    garden = client.get("/api/v1/garden", headers=headers_a).json()
    acorn = next(i for i in garden["catalog_items"] if i["slug"] == "starter-acorn")
    daisy = next(i for i in garden["catalog_items"] if i["slug"] == "meadow-daisy")
    stone = next(i for i in garden["catalog_items"] if i["slug"] == "mossy-stone")

    # All 11 slots accepted
    all_slots = [
        "left-1", "left-2", "center", "right-1", "right-2",
        "canopy-1", "canopy-2", "sky-1", "sky-2", "foreground-1", "foreground-2",
    ]
    for slot in all_slots:
        res = client.patch(
            f"/api/v1/garden/items/{acorn['id']}/placement",
            headers=headers_a,
            json={"is_placed": True, "slot_position": slot},
        )
        assert res.status_code == 200
        assert res.json()["slot_position"] == slot

    # Missing slot_position when placing -> 422
    assert (
        client.patch(
            f"/api/v1/garden/items/{acorn['id']}/placement",
            headers=headers_a,
            json={"is_placed": True, "slot_position": None},
        ).status_code
        == 422
    )

    # Case A: Unplaced daisy placed into occupied slot 'foreground-2' unplaces acorn
    rep = client.patch(
        f"/api/v1/garden/items/{daisy['id']}/placement",
        headers=headers_a,
        json={"is_placed": True, "slot_position": "foreground-2"},
    )
    assert rep.status_code == 200
    assert rep.json()["is_placed"] is True
    assert rep.json()["slot_position"] == "foreground-2"

    g_after_rep = client.get("/api/v1/garden", headers=headers_a).json()
    acorn_state = next(i for i in g_after_rep["catalog_items"] if i["id"] == acorn["id"])
    assert acorn_state["is_placed"] is False
    assert acorn_state["slot_position"] is None

    # Case B: Place stone in 'sky-1', then move stone into daisy's 'foreground-2' -> swaps!
    client.patch(
        f"/api/v1/garden/items/{stone['id']}/placement",
        headers=headers_a,
        json={"is_placed": True, "slot_position": "sky-1"},
    )
    swap = client.patch(
        f"/api/v1/garden/items/{stone['id']}/placement",
        headers=headers_a,
        json={"is_placed": True, "slot_position": "foreground-2"},
    )
    assert swap.status_code == 200
    assert swap.json()["slot_position"] == "foreground-2"

    g_after_swap = client.get("/api/v1/garden", headers=headers_a).json()
    daisy_after = next(i for i in g_after_swap["catalog_items"] if i["id"] == daisy["id"])
    stone_after = next(i for i in g_after_swap["catalog_items"] if i["id"] == stone["id"])
    assert daisy_after["is_placed"] is True and daisy_after["slot_position"] == "sky-1"
    assert stone_after["is_placed"] is True and stone_after["slot_position"] == "foreground-2"

    # Unplace clears slot_position and awards 0 GP
    unp = client.patch(
        f"/api/v1/garden/items/{stone['id']}/placement",
        headers=headers_a,
        json={"is_placed": False},
    )
    assert unp.status_code == 200
    assert unp.json()["is_placed"] is False
    assert unp.json()["slot_position"] is None
    assert client.get("/api/v1/garden", headers=headers_a).json()["total_points"] == g_after_swap["total_points"]

    # Cross-user rejected
    assert (
        client.patch(
            f"/api/v1/garden/items/{acorn['id']}/placement",
            headers=headers_b,
            json={"is_placed": True, "slot_position": "center"},
        ).status_code
        == 404
    )


def test_garden_concurrent_slot_placement_and_rollback(client, db_session, monkeypatch, test_engine):
    seed_catalogs(db_session)
    headers, user = _auth_headers(client, email="conc.slot@example.com")
    uid = user["id"]

    garden_service.award_points(
        db_session,
        user_id=uid,
        source_type="task",
        source_id=1,
        event_key="conc-slot:60",
        points=60,
        description="Unlock acorn and daisy",
    )
    db_session.commit()

    garden = client.get("/api/v1/garden", headers=headers).json()
    acorn_id = next(i for i in garden["catalog_items"] if i["slug"] == "starter-acorn")["id"]
    daisy_id = next(i for i in garden["catalog_items"] if i["slug"] == "meadow-daisy")["id"]

    SessionLocal = sessionmaker(bind=test_engine, autocommit=False, autoflush=False)

    def _place(item_id):
        with SessionLocal() as s:
            u = s.scalar(select(User).where(User.id == uid))
            garden_service.update_item_placement(
                s,
                user=u,
                item_id=item_id,
                payload=GardenItemPlacementUpdate(is_placed=True, slot_position="sky-2"),
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(_place, acorn_id)
        f2 = pool.submit(_place, daisy_id)
        f1.result()
        f2.result()

    with SessionLocal() as s:
        occupants = s.scalars(
            select(UserGardenItem).where(
                UserGardenItem.user_id == uid,
                UserGardenItem.is_placed.is_(True),
                UserGardenItem.slot_position == "sky-2",
            )
        ).all()
        assert len(occupants) == 1

    # Rollback test: failure during achievement evaluation rolls back placement
    def _boom(*args, **kwargs):
        raise RuntimeError("Simulated placement failure")

    monkeypatch.setattr(garden_service, "_evaluate_achievements_once", _boom)
    user_obj = db_session.scalar(select(User).where(User.id == uid))
    with pytest.raises(RuntimeError):
        garden_service.update_item_placement(
            db_session,
            user=user_obj,
            item_id=acorn_id,
            payload=GardenItemPlacementUpdate(is_placed=True, slot_position="foreground-1"),
        )

    db_session.expire_all()
    fg1 = db_session.scalars(
        select(UserGardenItem).where(
            UserGardenItem.user_id == uid,
            UserGardenItem.slot_position == "foreground-1",
        )
    ).all()
    assert fg1 == []


def test_garden_expanded_achievements_and_criteria_semantics(client, db_session):
    seed_catalogs(db_session)
    headers, user = _auth_headers(client, email="ach.exp@example.com")
    uid = user["id"]

    # 1. Grant 700 GP -> Stage 4 (Blooming Tree): unlocks blooming-grove (+60 GP), curated-meadow (+25 GP)
    # Note: first-seed-planted (+10) + rising-sapling (+40) + blooming-grove (+60) + curated-meadow (+25)
    award = garden_service.award_points(
        db_session,
        user_id=uid,
        source_type="task",
        source_id=999,
        event_key="stage4-test:700",
        points=700,
        description="Reach Stage 4 Blooming Tree",
    )
    db_session.commit()
    assert "blooming-grove" in award.newly_unlocked_achievements
    assert "curated-meadow" in award.newly_unlocked_achievements
    assert "ancient-canopy" not in award.newly_unlocked_achievements

    # 2. garden-decorator: counts 'decoration' category ONLY (not flowers/seeds!)
    g = client.get("/api/v1/garden", headers=headers).json()
    flowers = [i for i in g["catalog_items"] if i["is_unlocked"] and i["category"] == "flower"]
    decos = [i for i in g["catalog_items"] if i["is_unlocked"] and i["category"] == "decoration"]
    assert len(flowers) >= 2 and len(decos) >= 3

    # Place 2 flowers and 2 decorations -> garden-decorator must NOT unlock
    client.patch(f"/api/v1/garden/items/{flowers[0]['id']}/placement", headers=headers, json={"is_placed": True, "slot_position": "left-1"})
    client.patch(f"/api/v1/garden/items/{flowers[1]['id']}/placement", headers=headers, json={"is_placed": True, "slot_position": "left-2"})
    client.patch(f"/api/v1/garden/items/{decos[0]['id']}/placement", headers=headers, json={"is_placed": True, "slot_position": "right-1"})
    res_d2 = client.patch(f"/api/v1/garden/items/{decos[1]['id']}/placement", headers=headers, json={"is_placed": True, "slot_position": "right-2"}).json()
    assert res_d2["garden_award"] is None

    # Place 3rd decoration -> unlocks garden-decorator (+20 GP)!
    res_d3 = client.patch(f"/api/v1/garden/items/{decos[2]['id']}/placement", headers=headers, json={"is_placed": True, "slot_position": "foreground-1"}).json()
    assert res_d3["garden_award"]["points_awarded"] == 20
    assert "garden-decorator" in res_d3["garden_award"]["newly_unlocked_achievements"]

    # Unplacing one decoration updates current_progress to 2, does NOT revoke achievement or GP
    pts_before_unplace = client.get("/api/v1/garden", headers=headers).json()["total_points"]
    client.patch(f"/api/v1/garden/items/{decos[2]['id']}/placement", headers=headers, json={"is_placed": False})
    g_after_unplace = client.get("/api/v1/garden", headers=headers).json()
    assert g_after_unplace["total_points"] == pts_before_unplace
    gd_ach = next(a for a in g_after_unplace["achievements"] if a["slug"] == "garden-decorator")
    assert gd_ach["is_unlocked"] is True
    assert gd_ach["current_progress"] == 2

    # 3. dedicated-planner (25 tasks), habit-keeper-30 (30 distinct habit days), vision-architect (3 goals)
    for idx in range(25):
        db_session.add(Task(user_id=uid, title=f"Task {idx}", status="done"))

    h1 = Habit(user_id=uid, title="Habit 1")
    h2 = Habit(user_id=uid, title="Habit 2")
    db_session.add_all([h1, h2])
    db_session.flush()
    base_day = date(2026, 1, 1)
    for day_offset in range(29):
        db_session.add(HabitLog(user_id=uid, habit_id=h1.id, log_date=base_day + timedelta(days=day_offset), completed_count=1, is_completed=True))
    # Multiple habits on the same 30th day count as 1 day
    db_session.add(HabitLog(user_id=uid, habit_id=h1.id, log_date=base_day + timedelta(days=29), completed_count=1, is_completed=True))
    db_session.add(HabitLog(user_id=uid, habit_id=h2.id, log_date=base_day + timedelta(days=29), completed_count=1, is_completed=True))

    for g_idx in range(3):
        goal = Goal(user_id=uid, title=f"Goal {g_idx}", status="completed")
        db_session.add(goal)
        db_session.flush()
        db_session.add(
            GardenPointEvent(
                user_id=uid,
                source_type="goal",
                source_id=goal.id,
                event_key=f"goal_complete:{goal.id}",
                points=30,
                description=f"Completed Goal {g_idx}",
            )
        )
    db_session.commit()

    # Trigger evaluation via a single award_points call
    eval_award = garden_service.award_points(
        db_session,
        user_id=uid,
        source_type="task",
        source_id=1000,
        event_key="eval-trigger:10",
        points=10,
        description="Trigger expanded achievement evaluation",
    )
    db_session.commit()
    for slug in ("dedicated-planner", "habit-keeper-30", "vision-architect"):
        assert slug in eval_award.newly_unlocked_achievements

    # Repeated evaluation does not duplicate achievements
    ach_rows = db_session.scalars(
        select(UserAchievement).where(UserAchievement.user_id == uid)
    ).all()
    assert len(ach_rows) == len({a.achievement_id for a in ach_rows})
