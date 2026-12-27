from datetime import datetime, timedelta
from zoneinfo import ZoneInfo


def _auth_headers(client, email="taskuser@example.com"):
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": "Task User", "email": email, "password": "Password123"},
    )
    assert resp.status_code == 201
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_tasks_crud_filters_and_search(client):
    headers = _auth_headers(client)
    today = datetime.now(ZoneInfo("UTC")).date()
    tomorrow = today + timedelta(days=1)

    t1 = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={
            "title": "Water indoor ferns",
            "priority": "high",
            "category": "Home",
            "due_date": today.isoformat(),
        },
    )
    assert t1.status_code == 201

    t2 = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={
            "title": "Plan weekend hike",
            "notes": "Check trail weather",
            "priority": "low",
            "category": "Personal",
            "due_date": tomorrow.isoformat(),
        },
    )
    assert t2.status_code == 201

    t3 = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={
            "title": "Archive old notes",
            "status": "done",
            "priority": "medium",
            "category": "Work",
        },
    )
    assert t3.status_code == 201
    assert t3.json()["completed_at"] is not None

    assert len(client.get("/api/v1/tasks?filter=today", headers=headers).json()) == 1
    assert len(client.get("/api/v1/tasks?filter=upcoming", headers=headers).json()) == 1
    assert len(client.get("/api/v1/tasks?filter=completed", headers=headers).json()) == 1
    assert len(client.get("/api/v1/tasks?filter=all", headers=headers).json()) == 3

    assert len(client.get("/api/v1/tasks?priority=high", headers=headers).json()) == 1
    assert len(client.get("/api/v1/tasks?category=Personal", headers=headers).json()) == 1
    assert len(client.get("/api/v1/tasks?search=trail", headers=headers).json()) == 1

    # Delete
    del_resp = client.delete(f"/api/v1/tasks/{t1.json()['id']}", headers=headers)
    assert del_resp.status_code == 204


def test_task_completion_timestamp_idempotency_and_reopen(client):
    headers = _auth_headers(client, email="taskdone@example.com")
    task = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={"title": "Complete milestone"},
    ).json()
    tid = task["id"]
    assert task["completed_at"] is None
    assert task["reward_event_key"] is None

    # Complete task
    done1 = client.patch(f"/api/v1/tasks/{tid}", headers=headers, json={"status": "done"}).json()
    first_completed_at = done1["completed_at"]
    assert first_completed_at is not None
    assert done1["reward_event_key"] == f"task_complete:{tid}"

    # Repeated update while already done preserves original completed_at
    done2 = client.patch(
        f"/api/v1/tasks/{tid}",
        headers=headers,
        json={"status": "done", "title": "Complete milestone v2"},
    ).json()
    assert done2["completed_at"] == first_completed_at

    # Reopen clears completed_at
    reopened = client.patch(f"/api/v1/tasks/{tid}", headers=headers, json={"status": "todo"}).json()
    assert reopened["completed_at"] is None
    assert reopened["reward_event_key"] is None


def test_tasks_cross_user_isolation_and_invalid_goal(client):
    headers_a = _auth_headers(client, email="alice.t@example.com")
    headers_b = _auth_headers(client, email="bob.t@example.com")

    # Invalid / unimplemented goal_id must be rejected
    bad_goal = client.post(
        "/api/v1/tasks",
        headers=headers_a,
        json={"title": "Linked task", "goal_id": 123},
    )
    assert bad_goal.status_code == 422

    task = client.post("/api/v1/tasks", headers=headers_a, json={"title": "Alice Task"}).json()
    tid = task["id"]

    assert client.patch(f"/api/v1/tasks/{tid}", headers=headers_b, json={"status": "done"}).status_code == 404
    assert client.delete(f"/api/v1/tasks/{tid}", headers=headers_b).status_code == 404


def test_task_estimated_minutes_crud_and_validation(client):
    headers = _auth_headers(client, email="duration.t@example.com")

    # Invalid durations -> 422
    assert (
        client.post(
            "/api/v1/tasks",
            headers=headers,
            json={"title": "Zero min", "estimated_minutes": 0},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/tasks",
            headers=headers,
            json={"title": "Negative min", "estimated_minutes": -15},
        ).status_code
        == 422
    )

    # Create with estimated_minutes
    created = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={"title": "Deep focus", "estimated_minutes": 45},
    )
    assert created.status_code == 201
    tid = created.json()["id"]
    assert created.json()["estimated_minutes"] == 45

    # Update estimated_minutes and then clear it to null
    updated = client.patch(
        f"/api/v1/tasks/{tid}",
        headers=headers,
        json={"estimated_minutes": 90},
    )
    assert updated.status_code == 200
    assert updated.json()["estimated_minutes"] == 90

    cleared = client.patch(
        f"/api/v1/tasks/{tid}",
        headers=headers,
        json={"estimated_minutes": None},
    )
    assert cleared.status_code == 200
    assert cleared.json()["estimated_minutes"] is None
