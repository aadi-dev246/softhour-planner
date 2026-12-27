from app.db.seed import seed_catalogs


def _auth_headers(client, email="dash@example.com", tz="UTC"):
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": "Dash User", "email": email, "password": "Password123"},
    )
    assert resp.status_code == 201
    headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}
    if tz != "UTC":
        client.patch(
            "/api/v1/users/me/preferences",
            headers=headers,
            json={"timezone": tz, "daily_water_goal_ml": 2400, "week_start_day": "sunday"},
        )
    return headers


def test_dashboard_summary_real_data_timezone_and_isolation(client, db_session):
    seed_catalogs(db_session)
    headers_a = _auth_headers(client, email="dash.a@example.com", tz="America/New_York")
    headers_b = _auth_headers(client, email="dash.b@example.com")

    # Create habit, task, and calendar event for User A on 2026-12-24
    habit = client.post("/api/v1/habits", headers=headers_a, json={"title": "Morning Tea"}).json()
    client.put(
        f"/api/v1/habits/{habit['id']}/log",
        headers=headers_a,
        json={"date": "2026-12-24", "is_completed": True},
    )

    client.post(
        "/api/v1/tasks",
        headers=headers_a,
        json={"title": "Read chapter 1", "priority": "high", "due_date": "2026-12-24"},
    )

    client.post(
        "/api/v1/calendar/events",
        headers=headers_a,
        json={
            "title": "Quiet Block",
            "start_at": "2026-12-24T10:00:00",
            "end_at": "2026-12-24T11:00:00",
        },
    )

    # Create data for User B that must NOT leak into User A's summary
    client.post(
        "/api/v1/tasks",
        headers=headers_b,
        json={"title": "Bob Secret Task", "due_date": "2026-12-24"},
    )

    summary = client.get("/api/v1/dashboard/summary?date=2026-12-24", headers=headers_a)
    assert summary.status_code == 200
    data = summary.json()

    assert data["date"] == "2026-12-24"
    assert data["timezone"] == "America/New_York"
    assert data["week_start_day"] == "sunday"
    assert data["daily_water_goal_ml"] == 2400

    assert data["tasks_today"]["pending_count"] == 1
    assert data["tasks_today"]["items"][0]["title"] == "Read chapter 1"

    assert data["habits_today"]["total_count"] == 1
    assert data["habits_today"]["completed_count"] == 1

    assert len(data["events_today"]) == 1
    assert data["events_today"][0]["title"] == "Quiet Block"

    assert data["garden"]["total_points"] == 25  # +15 habit +10 first-seed-planted
    assert len(data["weekly_consistency"]) == 7
    assert data["weekly_consistency"][-1]["habits_completed"] == 1

    # User B summary must be isolated
    summary_b = client.get("/api/v1/dashboard/summary?date=2026-12-24", headers=headers_b).json()
    assert summary_b["tasks_today"]["pending_count"] == 1
    assert summary_b["tasks_today"]["items"][0]["title"] == "Bob Secret Task"
    assert summary_b["habits_today"]["total_count"] == 0
    assert summary_b["garden"]["total_points"] == 0


def test_dashboard_wellness_projection_privacy_and_isolation(client):
    res_a = client.post(
        "/api/v1/auth/register",
        json={"name": "Alice", "email": "dash.well.a@example.com", "password": "Password123!"},
    )
    assert res_a.status_code == 201
    headers_a = {"Authorization": f"Bearer {res_a.json()['access_token']}"}

    res_b = client.post(
        "/api/v1/auth/register",
        json={"name": "Bob", "email": "dash.well.b@example.com", "password": "Password123!"},
    )
    assert res_b.status_code == 201
    headers_b = {"Authorization": f"Bearer {res_b.json()['access_token']}"}

    # Empty state: no mood check-in, zero breathing sessions
    empty_dash = client.get("/api/v1/dashboard/summary?date=2026-12-24", headers=headers_a).json()
    assert empty_dash["wellness_today"] == {
        "has_mood_checkin": False,
        "mindfulness_minutes_today": 0,
        "breathing_sessions_today": 0,
    }

    # Log two breathing sessions (120s + 180s = 5 min) - backend derives local_date from user's timezone
    b1 = client.post(
        "/api/v1/wellness/breathing",
        headers=headers_a,
        json={"pattern": "box_breathing", "duration_seconds": 120},
    )
    assert b1.status_code == 201
    session_local_date = b1.json()["local_date"]

    assert (
        client.post(
            "/api/v1/wellness/breathing",
            headers=headers_a,
            json={"pattern": "calm_breath", "duration_seconds": 180},
        ).status_code
        == 201
    )

    # Log mood for that same local_date with private note and emotion tags
    assert (
        client.put(
            f"/api/v1/wellness/moods/{session_local_date}",
            headers=headers_a,
            json={
                "mood_level": "good",
                "emotion_tags": ["calm", "grateful"],
                "journal_note": "Very private journal reflection",
            },
        ).status_code
        == 200
    )

    # Log budget income for Alice to verify dashboard never exposes financial data
    cats = client.get("/api/v1/budget/categories", headers=headers_a).json()
    salary_id = next(c["id"] for c in cats if c["name"] == "Salary")
    assert (
        client.post(
            "/api/v1/budget/transactions",
            headers=headers_a,
            json={
                "type": "income",
                "category_id": salary_id,
                "amount": "9000.00",
                "transaction_date": session_local_date,
            },
        ).status_code
        == 201
    )

    dash_a = client.get(
        f"/api/v1/dashboard/summary?date={session_local_date}", headers=headers_a
    ).json()
    assert dash_a["wellness_today"] == {
        "has_mood_checkin": True,
        "mindfulness_minutes_today": 5,
        "breathing_sessions_today": 2,
    }
    # Privacy: never expose mood_level, journal_note, emotion_tags, or financial fields
    assert "mood_level" not in dash_a["wellness_today"]
    assert "journal_note" not in dash_a["wellness_today"]
    assert "emotion_tags" not in dash_a["wellness_today"]
    raw_text = str(dash_a)
    assert "Very private journal reflection" not in raw_text
    assert "9000" not in raw_text
    assert "total_income" not in dash_a

    # Different date has zero wellness for Alice
    other_day = client.get("/api/v1/dashboard/summary?date=2020-01-01", headers=headers_a).json()
    assert other_day["wellness_today"] == {
        "has_mood_checkin": False,
        "mindfulness_minutes_today": 0,
        "breathing_sessions_today": 0,
    }

    # Isolation: Bob sees zeros
    dash_b = client.get(
        f"/api/v1/dashboard/summary?date={session_local_date}", headers=headers_b
    ).json()
    assert dash_b["wellness_today"] == {
        "has_mood_checkin": False,
        "mindfulness_minutes_today": 0,
        "breathing_sessions_today": 0,
    }


def test_dashboard_summary_recurring_events_and_exceptions(client, db_session):
    seed_catalogs(db_session)
    headers_a = _auth_headers(client, email="dash.rec.a@example.com", tz="America/New_York")
    headers_b = _auth_headers(client, email="dash.rec.b@example.com")

    ev = client.post(
        "/api/v1/calendar/events",
        headers=headers_a,
        json={
            "title": "Morning Walk",
            "start_at": "2026-12-20T10:00:00",
            "end_at": "2026-12-20T11:00:00",
            "recurrence_frequency": "daily",
        },
    )
    assert ev.status_code == 201
    eid = ev.json()["id"]

    # 2026-12-24 includes the recurring occurrence
    day24 = client.get("/api/v1/dashboard/summary?date=2026-12-24", headers=headers_a).json()
    assert len(day24["events_today"]) == 1
    assert day24["events_today"][0]["title"] == "Morning Walk"
    assert day24["events_today"][0]["is_recurring"] is True
    assert day24["events_today"][0]["occurrence_date"] == "2026-12-24"

    # Cancel 2026-12-24 occurrence -> excluded from events_today
    del_resp = client.delete(
        f"/api/v1/calendar/events/{eid}?scope=this_occurrence&occurrence_date=2026-12-24",
        headers=headers_a,
    )
    assert del_resp.status_code == 204
    day24_after = client.get("/api/v1/dashboard/summary?date=2026-12-24", headers=headers_a).json()
    assert day24_after["events_today"] == []

    # Modify 2026-12-25 occurrence -> included with updated title
    mod_resp = client.patch(
        f"/api/v1/calendar/events/{eid}",
        headers=headers_a,
        json={
            "scope": "this_occurrence",
            "occurrence_date": "2026-12-25",
            "title": "Holiday Walk",
        },
    )
    assert mod_resp.status_code == 200
    day25 = client.get("/api/v1/dashboard/summary?date=2026-12-25", headers=headers_a).json()
    assert len(day25["events_today"]) == 1
    assert day25["events_today"][0]["title"] == "Holiday Walk"
    assert day25["events_today"][0]["is_exception"] is True

    # Cross-user isolation: User B sees no events
    day25_b = client.get("/api/v1/dashboard/summary?date=2026-12-25", headers=headers_b).json()
    assert day25_b["events_today"] == []


def test_dashboard_summary_moved_recurring_occurrence_today(client, db_session):
    seed_catalogs(db_session)
    headers_a = _auth_headers(client, email="dash.moved.a@example.com", tz="America/New_York")
    headers_b = _auth_headers(client, email="dash.moved.b@example.com", tz="America/New_York")

    rec = client.post(
        "/api/v1/calendar/events",
        headers=headers_a,
        json={
            "title": "Daily Focus",
            "start_at": "2026-12-20T09:00:00",
            "end_at": "2026-12-20T10:00:00",
            "recurrence_frequency": "daily",
        },
    ).json()
    eid = rec["id"]

    # Move 2026-12-22 occurrence onto 2026-12-24
    assert (
        client.patch(
            f"/api/v1/calendar/events/{eid}",
            headers=headers_a,
            json={
                "scope": "this_occurrence",
                "occurrence_date": "2026-12-22",
                "title": "Moved To Today",
                "start_at": "2026-12-24T15:00:00",
                "end_at": "2026-12-24T16:00:00",
            },
        ).status_code
        == 200
    )

    # Cancel regular 2026-12-24 occurrence
    assert (
        client.delete(
            f"/api/v1/calendar/events/{eid}?scope=this_occurrence&occurrence_date=2026-12-24",
            headers=headers_a,
        ).status_code
        == 204
    )

    # Add a normal non-recurring event on 2026-12-24
    assert (
        client.post(
            "/api/v1/calendar/events",
            headers=headers_a,
            json={
                "title": "One-Off Lunch",
                "start_at": "2026-12-24T11:00:00",
                "end_at": "2026-12-24T12:00:00",
            },
        ).status_code
        == 201
    )

    # User B event on 2026-12-24 must not leak
    assert (
        client.post(
            "/api/v1/calendar/events",
            headers=headers_b,
            json={
                "title": "User B Private",
                "start_at": "2026-12-24T12:00:00",
                "end_at": "2026-12-24T13:00:00",
            },
        ).status_code
        == 201
    )

    dash_a = client.get("/api/v1/dashboard/summary?date=2026-12-24", headers=headers_a).json()
    assert [(e["title"], e["is_exception"], e["occurrence_date"]) for e in dash_a["events_today"]] == [
        ("One-Off Lunch", False, None),
        ("Moved To Today", True, "2026-12-22"),
    ]

    dash_b = client.get("/api/v1/dashboard/summary?date=2026-12-24", headers=headers_b).json()
    assert [e["title"] for e in dash_b["events_today"]] == ["User B Private"]
