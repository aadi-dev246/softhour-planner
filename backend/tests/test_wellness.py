from concurrent.futures import ThreadPoolExecutor
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker

from app.models.garden import GardenPointEvent, GardenProfile
from app.models.user import User
from app.models.wellness import WaterLog
from app.schemas.wellness import WaterMigrationItem, WaterMigrationRequest
from app.services import wellness_service


def _auth_headers(client, email="wellness@example.com", tz="UTC"):
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": "Wellness User", "email": email, "password": "Password123"},
    )
    assert resp.status_code == 201
    headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}
    if tz != "UTC":
        client.patch(
            "/api/v1/users/me/preferences",
            headers=headers,
            json={"timezone": tz, "daily_water_goal_ml": 2500},
        )
    return headers, resp.json()["user"]


def test_water_crud_dashboard_sync_and_zero_gp(client, db_session):
    headers_a, user_a = _auth_headers(client, email="water.a@example.com", tz="Asia/Kolkata")
    headers_b, _ = _auth_headers(client, email="water.b@example.com")

    w1 = client.post(
        "/api/v1/wellness/water",
        headers=headers_a,
        json={"amount_ml": 300, "date": "2026-12-24", "note": "Morning glass"},
    )
    assert w1.status_code == 201
    entry_id = w1.json()["id"]

    w2 = client.post(
        "/api/v1/wellness/water",
        headers=headers_a,
        json={"amount_ml": 500, "date": "2026-12-24"},
    )
    assert w2.status_code == 201

    daily = client.get("/api/v1/wellness/water?date=2026-12-24", headers=headers_a)
    assert daily.status_code == 200
    assert daily.json()["daily_goal_ml"] == 2500
    assert daily.json()["total_ml"] == 800
    assert len(daily.json()["entries"]) == 2

    # Update entry
    upd = client.patch(
        f"/api/v1/wellness/water/{entry_id}",
        headers=headers_a,
        json={"amount_ml": 350, "note": "Updated glass"},
    )
    assert upd.status_code == 200
    assert upd.json()["amount_ml"] == 350

    # Dashboard summary reflects persistent water_today_ml
    dash = client.get("/api/v1/dashboard/summary?date=2026-12-24", headers=headers_a).json()
    assert dash["water_today_ml"] == 850
    assert dash["daily_water_goal_ml"] == 2500

    # Zero GP awarded for water intake
    gp_count = db_session.scalar(
        select(func.count(GardenPointEvent.id)).where(GardenPointEvent.user_id == user_a["id"])
    )
    assert gp_count == 0

    # Cross-user isolation
    assert client.patch(f"/api/v1/wellness/water/{entry_id}", headers=headers_b, json={"amount_ml": 100}).status_code == 404
    assert client.delete(f"/api/v1/wellness/water/{entry_id}", headers=headers_b).status_code == 404

    # Delete entry
    assert client.delete(f"/api/v1/wellness/water/{entry_id}", headers=headers_a).status_code == 204


def test_water_migration_idempotency_reconciliation_and_concurrency(client, test_engine, db_session):
    headers, user = _auth_headers(client, email="migrate.w@example.com")

    # User already has a fresh backend water entry for 2026-12-24
    existing = client.post(
        "/api/v1/wellness/water",
        headers=headers,
        json={"amount_ml": 250, "date": "2026-12-24"},
    )
    assert existing.status_code == 201

    # Migrate legacy localStorage data for 2026-12-24 (must NOT be discarded) & 2026-12-23
    mig1 = client.post(
        "/api/v1/wellness/water/migrate",
        headers=headers,
        json={
            "items": [
                {"date": "2026-12-24", "amount_ml": 750},
                {"date": "2026-12-23", "amount_ml": 1200},
            ]
        },
    )
    assert mig1.status_code == 200
    assert mig1.json()["entries_created"] == 2

    # Repeated migration call must NOT create duplicates
    mig2 = client.post(
        "/api/v1/wellness/water/migrate",
        headers=headers,
        json={
            "items": [
                {"date": "2026-12-24", "amount_ml": 750},
                {"date": "2026-12-23", "amount_ml": 1200},
            ]
        },
    )
    assert mig2.status_code == 200
    assert mig2.json()["entries_created"] == 0
    assert len(mig2.json()["already_migrated_dates"]) == 2

    # Total for 2026-12-24 = 250 (new) + 750 (migrated) = 1000
    daily = client.get("/api/v1/wellness/water?date=2026-12-24", headers=headers).json()
    assert daily["total_ml"] == 1000

    # Concurrent multi-tab migration for a new date (2026-12-22)
    SessionFactory = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)
    uid = user["id"]

    def worker(_idx: int) -> int:
        with SessionFactory() as session:
            u = session.scalar(select(User).where(User.id == uid))
            res = wellness_service.migrate_local_water(
                session,
                user=u,
                payload=WaterMigrationRequest(
                    items=[WaterMigrationItem(date=date(2026, 12, 22), amount_ml=500)]
                ),
            )
            return res.entries_created

    with ThreadPoolExecutor(max_workers=4) as pool:
        created_counts = list(pool.map(worker, range(4)))

    assert sum(created_counts) == 1
    db_session.rollback()
    assert db_session.scalar(
        select(func.count(WaterLog.id)).where(
            WaterLog.user_id == uid, WaterLog.log_date == date(2026, 12, 22)
        )
    ) == 1


def test_mood_journal_upsert_privacy_and_validation(client):
    headers_a, _ = _auth_headers(client, email="mood.a@example.com")
    headers_b, _ = _auth_headers(client, email="mood.b@example.com")

    # Create mood for 2026-12-24
    m1 = client.put(
        "/api/v1/wellness/moods/2026-12-24",
        headers=headers_a,
        json={
            "mood_level": "good",
            "emotion_tags": ["Calm", " grateful ", "calm"],
            "journal_note": "Private reflection about a peaceful morning.",
        },
    )
    assert m1.status_code == 200
    assert m1.json()["emotion_tags"] == ["calm", "grateful"]

    # Update same date -> still one entry
    m2 = client.put(
        "/api/v1/wellness/moods/2026-12-24",
        headers=headers_a,
        json={"mood_level": "excellent", "emotion_tags": ["rested"]},
    )
    assert m2.status_code == 200
    assert m2.json()["id"] == m1.json()["id"]
    assert m2.json()["mood_level"] == "excellent"

    # Invalid mood level & oversized note -> 422
    assert client.put(
        "/api/v1/wellness/moods/2026-12-24",
        headers=headers_a,
        json={"mood_level": "invalid"},
    ).status_code == 422
    assert client.put(
        "/api/v1/wellness/moods/2026-12-24",
        headers=headers_a,
        json={"mood_level": "good", "journal_note": "x" * 2001},
    ).status_code == 422

    # Privacy: User B cannot see or delete User A's mood
    b_list = client.get(
        "/api/v1/wellness/moods?start=2026-12-01&end=2026-12-31",
        headers=headers_b,
    ).json()
    assert b_list == []
    assert client.delete("/api/v1/wellness/moods/2026-12-24", headers=headers_b).status_code == 404

    # Delete own mood
    assert client.delete("/api/v1/wellness/moods/2026-12-24", headers=headers_a).status_code == 204


def test_breathing_sessions_validation_summary_and_isolation(client, db_session):
    headers_a, user_a = _auth_headers(client, email="breath.a@example.com")
    headers_b, _ = _auth_headers(client, email="breath.b@example.com")

    # Invalid pattern & duration -> 422
    assert client.post(
        "/api/v1/wellness/breathing",
        headers=headers_a,
        json={"pattern": "unknown_pattern", "duration_seconds": 120},
    ).status_code == 422
    assert client.post(
        "/api/v1/wellness/breathing",
        headers=headers_a,
        json={"pattern": "box_breathing", "duration_seconds": 10},
    ).status_code == 422

    b1 = client.post(
        "/api/v1/wellness/breathing",
        headers=headers_a,
        json={"pattern": "box_breathing", "duration_seconds": 180},
    )
    assert b1.status_code == 201
    sid = b1.json()["id"]
    local_d = b1.json()["local_date"]

    history = client.get(
        f"/api/v1/wellness/breathing?start={local_d}&end={local_d}",
        headers=headers_a,
    ).json()
    assert history["session_count"] == 1
    assert history["total_minutes"] == 3

    # Unified summary
    summary = client.get(f"/api/v1/wellness/summary?date={local_d}&days=7", headers=headers_a)
    assert summary.status_code == 200
    assert summary.json()["today_mindfulness_minutes"] == 3
    assert len(summary.json()["water_history"]) == 7
    assert len(summary.json()["mood_trend"]) == 7
    assert len(summary.json()["mindfulness_history"]) == 7

    # Zero GP awarded
    profile = db_session.scalar(select(GardenProfile).where(GardenProfile.user_id == user_a["id"]))
    assert profile.total_points == 0

    # Cross-user delete -> 404
    assert client.delete(f"/api/v1/wellness/breathing/{sid}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/v1/wellness/breathing/{sid}", headers=headers_a).status_code == 204


def test_sleep_logs_overnight_timezone_validation_and_isolation(client, db_session):
    headers_a, user_a = _auth_headers(client, email="sleep.a@example.com")
    headers_b, _ = _auth_headers(client, email="sleep.b@example.com")

    # Configure User A timezone to Asia/Kolkata (+05:30)
    pref_resp = client.patch(
        "/api/v1/users/me/preferences",
        headers=headers_a,
        json={"timezone": "Asia/Kolkata"},
    )
    assert pref_resp.status_code == 200

    # Invalid window (wake <= bedtime) -> 422
    assert (
        client.post(
            "/api/v1/wellness/sleep",
            headers=headers_a,
            json={
                "bedtime_at": "2026-12-25T07:00:00+05:30",
                "wake_at": "2026-12-25T06:00:00+05:30",
            },
        ).status_code
        == 422
    )

    # Invalid quality rating -> 422
    assert (
        client.post(
            "/api/v1/wellness/sleep",
            headers=headers_a,
            json={
                "bedtime_at": "2026-12-24T23:00:00+05:30",
                "wake_at": "2026-12-25T07:00:00+05:30",
                "quality_rating": 6,
            },
        ).status_code
        == 422
    )

    # Overnight sleep crossing midnight (23:30 on Dec 24 -> 07:15 on Dec 25 IST = 465 min)
    created = client.post(
        "/api/v1/wellness/sleep",
        headers=headers_a,
        json={
            "bedtime_at": "2026-12-24T23:30:00+05:30",
            "wake_at": "2026-12-25T07:15:00+05:30",
            "quality_rating": 4,
        },
    )
    assert created.status_code == 201
    s_data = created.json()
    sid = s_data["id"]
    assert s_data["sleep_date"] == "2026-12-25"
    assert s_data["duration_minutes"] == 465
    assert s_data["quality_rating"] == 4

    # Duplicate sleep_date -> 409 Conflict
    dup = client.post(
        "/api/v1/wellness/sleep",
        headers=headers_a,
        json={
            "bedtime_at": "2026-12-24T23:00:00+05:30",
            "wake_at": "2026-12-25T06:00:00+05:30",
        },
    )
    assert dup.status_code == 409

    # Update wake time & quality rating
    updated = client.patch(
        f"/api/v1/wellness/sleep/{sid}",
        headers=headers_a,
        json={
            "wake_at": "2026-12-25T08:00:00+05:30",
            "quality_rating": 5,
        },
    )
    assert updated.status_code == 200
    assert updated.json()["duration_minutes"] == 510
    assert updated.json()["quality_rating"] == 5

    # History & summary
    hist = client.get(
        "/api/v1/wellness/sleep?start=2026-12-19&end=2026-12-25",
        headers=headers_a,
    )
    assert hist.status_code == 200
    assert hist.json()["logged_nights"] == 1
    assert hist.json()["average_duration_minutes"] == 510
    assert hist.json()["average_quality_rating"] == 5.0
    assert len(hist.json()["trend"]) == 7

    summary = client.get(
        "/api/v1/wellness/sleep/summary?date=2026-12-25&days=7",
        headers=headers_a,
    )
    assert summary.status_code == 200
    assert summary.json()["latest_log"]["id"] == sid

    # Zero GP awarded & NOT exposed on dashboard summary
    profile = db_session.scalar(select(GardenProfile).where(GardenProfile.user_id == user_a["id"]))
    assert profile.total_points == 0
    dash = client.get("/api/v1/dashboard/summary?date=2026-12-25", headers=headers_a).json()
    assert "sleep" not in dash
    assert "sleep_today" not in dash

    # Cross-user isolation -> 404
    assert (
        client.patch(
            f"/api/v1/wellness/sleep/{sid}",
            headers=headers_b,
            json={"quality_rating": 1},
        ).status_code
        == 404
    )
    assert client.delete(f"/api/v1/wellness/sleep/{sid}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/v1/wellness/sleep/{sid}", headers=headers_a).status_code == 204
