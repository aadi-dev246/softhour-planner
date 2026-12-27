from datetime import date, timedelta


def _auth_headers(client, email="habituser@example.com"):
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": "Habit User", "email": email, "password": "Password123"},
    )
    assert resp.status_code == 201
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_habits_crud_and_custom_schedule_validation(client):
    headers = _auth_headers(client)

    # Custom frequency without custom_days -> 422
    bad_custom = client.post(
        "/api/v1/habits",
        headers=headers,
        json={"title": "Invalid Custom", "frequency_type": "custom"},
    )
    assert bad_custom.status_code == 422

    # Valid custom habit with unsorted/duplicate days -> normalized
    create_resp = client.post(
        "/api/v1/habits",
        headers=headers,
        json={
            "title": "Morning Walk",
            "description": "15 min outside",
            "frequency_type": "custom",
            "custom_days": [5, 1, 3, 1],
            "target_per_day": 2,
            "icon": "sun",
            "color": "sage",
        },
    )
    assert create_resp.status_code == 201
    habit = create_resp.json()
    assert habit["custom_days"] == [1, 3, 5]
    assert habit["target_per_day"] == 2

    # Update & archive
    patch_resp = client.patch(
        f"/api/v1/habits/{habit['id']}",
        headers=headers,
        json={"title": "Evening Walk", "is_archived": True},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["title"] == "Evening Walk"
    assert patch_resp.json()["is_archived"] is True

    # Default list excludes archived; include_archived=true includes it
    active_list = client.get("/api/v1/habits", headers=headers).json()
    assert len(active_list) == 0
    all_list = client.get("/api/v1/habits?include_archived=true", headers=headers).json()
    assert len(all_list) == 1

    # Delete
    del_resp = client.delete(f"/api/v1/habits/{habit['id']}", headers=headers)
    assert del_resp.status_code == 204
    assert client.get("/api/v1/habits?include_archived=true", headers=headers).json() == []


def test_habit_log_idempotency_target_per_day_and_7_day_history(client):
    headers = _auth_headers(client, email="habitlog@example.com")
    habit = client.post(
        "/api/v1/habits",
        headers=headers,
        json={"title": "Drink Tea", "target_per_day": 2},
    ).json()
    hid = habit["id"]

    target_day = date(2026, 12, 20)
    prev_day = target_day - timedelta(days=2)

    # Partial count (1 < target 2) -> not completed
    partial = client.put(
        f"/api/v1/habits/{hid}/log",
        headers=headers,
        json={"date": target_day.isoformat(), "completed_count": 1},
    )
    assert partial.status_code == 200
    assert partial.json()["is_completed"] is False
    assert partial.json()["newly_completed"] is False
    assert partial.json()["reward_event_key"] is None

    # Reach target (2 >= 2) -> newly_completed=True
    done1 = client.put(
        f"/api/v1/habits/{hid}/log",
        headers=headers,
        json={"date": target_day.isoformat(), "completed_count": 2},
    )
    assert done1.status_code == 200
    assert done1.json()["is_completed"] is True
    assert done1.json()["newly_completed"] is True
    assert done1.json()["reward_event_key"] == f"habit_log:{hid}:2026-12-20"

    # Repeated identical request MUST NOT toggle off and MUST have newly_completed=False
    done2 = client.put(
        f"/api/v1/habits/{hid}/log",
        headers=headers,
        json={"date": target_day.isoformat(), "completed_count": 2},
    )
    assert done2.status_code == 200
    assert done2.json()["is_completed"] is True
    assert done2.json()["newly_completed"] is False

    # Log another day using explicit is_completed=True
    other = client.put(
        f"/api/v1/habits/{hid}/log",
        headers=headers,
        json={"date": prev_day.isoformat(), "is_completed": True},
    )
    assert other.status_code == 200
    assert other.json()["completed_count"] == 2

    # Check 7-day history and total_completions
    listed = client.get(f"/api/v1/habits?date={target_day.isoformat()}", headers=headers).json()
    assert len(listed) == 1
    item = listed[0]
    assert item["completed_on_date"] is True
    assert item["completed_count_on_date"] == 2
    assert item["total_completions"] == 2
    # 7-day window: [target-6 .. target] -> index 4 is target-2, index 6 is target
    assert item["last_7_days"] == [False, False, False, False, True, False, True]


def test_habits_cross_user_isolation_returns_404(client):
    headers_a = _auth_headers(client, email="alice.h@example.com")
    headers_b = _auth_headers(client, email="bob.h@example.com")

    habit = client.post("/api/v1/habits", headers=headers_a, json={"title": "Alice Habit"}).json()
    hid = habit["id"]

    assert client.patch(f"/api/v1/habits/{hid}", headers=headers_b, json={"title": "Hijack"}).status_code == 404
    assert client.delete(f"/api/v1/habits/{hid}", headers=headers_b).status_code == 404
    assert (
        client.put(f"/api/v1/habits/{hid}/log", headers=headers_b, json={"is_completed": True}).status_code
        == 404
    )
