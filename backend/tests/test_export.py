from datetime import date
import csv
import io
import json
import zipfile
from unittest.mock import patch

from sqlalchemy import func, select

from app.models.garden import GardenPointEvent, GardenProfile
from app.services.export_service import sanitize_csv_cell


def _auth_headers(client, *, email: str, name: str = "Export User"):
    reg = client.post(
        "/api/v1/auth/register",
        json={"name": name, "email": email, "password": "Password123"},
    )
    assert reg.status_code == 201
    data = reg.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]


def test_export_requires_authentication(client):
    assert client.get("/api/v1/export/json").status_code == 401
    assert client.get("/api/v1/export/csv?module=tasks").status_code == 401
    assert client.get("/api/v1/export/bundle?format=zip").status_code == 401


def test_export_completeness_isolation_security_and_invariants(client, db_session):
    headers_a, user_a = _auth_headers(client, email="export.a@example.com", name="Alice Export")
    headers_b, user_b = _auth_headers(client, email="export.b@example.com", name="Bob Export")

    # Configure timezone for User A
    assert (
        client.patch(
            "/api/v1/users/me/preferences",
            headers=headers_a,
            json={"timezone": "Asia/Kolkata"},
        ).status_code
        == 200
    )

    # Goal + Milestone + Vision Board for User A
    goal_a = client.post(
        "/api/v1/goals",
        headers=headers_a,
        json={"title": "Alice Goal", "horizon": "quarterly"},
    ).json()
    ms_a = client.post(
        f"/api/v1/goals/{goal_a['id']}/milestones",
        headers=headers_a,
        json={"title": "Alice Milestone", "sort_order": 1},
    ).json()
    vb_a = client.post(
        "/api/v1/vision-board",
        headers=headers_a,
        json={"title": "Alice Vision", "goal_id": goal_a["id"], "affirmation": "Stay calm"},
    ).json()

    # Task + Habit + HabitLog
    task_a = client.post(
        "/api/v1/tasks",
        headers=headers_a,
        json={
            "title": "Alice Task",
            "estimated_minutes": 45,
            "goal_id": goal_a["id"],
            "status": "done",
        },
    ).json()
    habit_a = client.post(
        "/api/v1/habits",
        headers=headers_a,
        json={"title": "Alice Habit", "frequency_type": "daily", "goal_id": goal_a["id"]},
    ).json()
    hlog_resp = client.put(
        f"/api/v1/habits/{habit_a['id']}/log",
        headers=headers_a,
        json={"date": date.today().isoformat(), "completed_count": 1},
    )
    assert hlog_resp.status_code == 200

    # Recurring Calendar Event + Exception
    ev_a = client.post(
        "/api/v1/calendar/events",
        headers=headers_a,
        json={
            "title": "Alice Weekly Sync",
            "start_at": "2026-12-01T10:00:00+05:30",
            "end_at": "2026-12-01T11:00:00+05:30",
            "recurrence_frequency": "weekly",
            "recurrence_interval": 1,
        },
    ).json()
    exc_resp = client.delete(
        f"/api/v1/calendar/events/{ev_a['id']}?scope=this_occurrence&occurrence_date=2026-12-08",
        headers=headers_a,
    )
    assert exc_resp.status_code == 204

    # Budget Category, Expense (with trailing zeros), Refund, Monthly Budget, Savings Goal + Contribution
    cats_a = client.get("/api/v1/budget/categories", headers=headers_a).json()
    exp_cat_id = next(c["id"] for c in cats_a if c["type"] == "expense")
    expense_a = client.post(
        "/api/v1/budget/transactions",
        headers=headers_a,
        json={
            "type": "expense",
            "category_id": exp_cat_id,
            "amount": "1250.50",
            "transaction_date": "2026-12-20",
            "payment_method": "upi",
            "description": "Alice Groceries",
            "client_request_id": "exp-a-1",
        },
    ).json()
    refund_a = client.post(
        "/api/v1/budget/transactions",
        headers=headers_a,
        json={
            "type": "refund",
            "category_id": exp_cat_id,
            "related_transaction_id": expense_a["id"],
            "amount": "250.50",
            "transaction_date": "2026-12-21",
            "payment_method": "upi",
            "description": "Partial refund",
            "client_request_id": "ref-a-1",
        },
    ).json()
    client.put(
        "/api/v1/budget/monthly/2026/12",
        headers=headers_a,
        json={
            "overall_limit": "5000.00",
            "category_allocations": [{"category_id": exp_cat_id, "allocated_amount": "2000.00"}],
        },
    )
    sg_a = client.post(
        "/api/v1/budget/savings-goals",
        headers=headers_a,
        json={"name": "Emergency Fund", "target_amount": "10000.00"},
    ).json()
    client.post(
        f"/api/v1/budget/savings-goals/{sg_a['id']}/contributions",
        headers=headers_a,
        json={"amount": "1000.00", "contribution_date": "2026-12-22"},
    )

    # Reading Book, Progress Log, Quote
    book_a = client.post(
        "/api/v1/reading/books",
        headers=headers_a,
        json={
            "title": "Alice Book",
            "total_pages": 200,
            "personal_notes": "Private reading reflection",
        },
    ).json()
    prog_resp = client.put(
        f"/api/v1/reading/books/{book_a['id']}/progress",
        headers=headers_a,
        json={"current_page": 40, "note": "Great chapter"},
    )
    assert prog_resp.status_code == 200
    client.post(
        f"/api/v1/reading/books/{book_a['id']}/quotes",
        headers=headers_a,
        json={"quote_text": "Calm minds build steady gardens.", "page_number": 12},
    )

    # Wellness: Water, Mood, Breathing, Sleep
    client.post(
        "/api/v1/wellness/water",
        headers=headers_a,
        json={"amount_ml": 500, "date": "2026-12-25"},
    )
    client.put(
        "/api/v1/wellness/moods/2026-12-25",
        headers=headers_a,
        json={"mood_level": "good", "journal_note": "Alice private mood note"},
    )
    client.post(
        "/api/v1/wellness/breathing",
        headers=headers_a,
        json={"pattern": "box_breathing", "duration_seconds": 120},
    )
    client.post(
        "/api/v1/wellness/sleep",
        headers=headers_a,
        json={
            "sleep_date": "2026-12-25",
            "bedtime_at": "2026-12-24T23:30:00+05:30",
            "wake_at": "2026-12-25T07:15:00+05:30",
            "quality_rating": 4,
        },
    )

    # User B creates isolated records that must NEVER appear in User A's export
    client.post("/api/v1/tasks", headers=headers_b, json={"title": "Bob Secret Task"})
    client.put(
        "/api/v1/wellness/moods/2026-12-25",
        headers=headers_b,
        json={"mood_level": "low", "journal_note": "Bob private mood"},
    )

    # Record Garden totals before export
    profile_before = db_session.scalar(
        select(GardenProfile).where(GardenProfile.user_id == user_a["id"])
    )
    points_before = profile_before.total_points
    events_before = db_session.scalar(
        select(func.count(GardenPointEvent.id)).where(GardenPointEvent.user_id == user_a["id"])
    )
    assert points_before == 25  # +10 task +15 habit

    # 1. JSON Export
    json_resp = client.get("/api/v1/export/json", headers=headers_a)
    assert json_resp.status_code == 200
    assert json_resp.headers["x-content-type-options"] == "nosniff"
    assert "softhour-export-" in json_resp.headers["content-disposition"]
    assert json_resp.headers["content-disposition"].endswith('.json"')

    raw_text = json_resp.text
    for forbidden in (
        "password_hash",
        "token_hash",
        "token_id",
        "request_payload_hash",
        "client_request_id",
        "Bob Secret Task",
        "Bob private mood",
    ):
        assert forbidden not in raw_text

    payload = json.loads(raw_text)
    assert payload["export_version"] == "1.0"
    assert payload["timezone"] == "Asia/Kolkata"
    assert payload["account"]["email"] == "export.a@example.com"

    mods = payload["modules"]
    assert mods["tasks"][0]["id"] == task_a["id"]
    assert mods["tasks"][0]["estimated_minutes"] == 45
    assert mods["habits"]["items"][0]["id"] == habit_a["id"]
    assert len(mods["habits"]["logs"]) == 1
    assert len(mods["calendar"]["events"]) == 1
    assert mods["calendar"]["events"][0]["recurrence_frequency"] == "weekly"
    assert len(mods["calendar"]["exceptions"]) == 1
    assert mods["calendar"]["exceptions"][0]["is_cancelled"] is True

    # Budget exact decimal strings & refund linkage
    tx_amounts = {t["id"]: t for t in mods["budget"]["transactions"]}
    assert tx_amounts[expense_a["id"]]["amount"] == "1250.5000"
    assert tx_amounts[refund_a["id"]]["amount"] == "250.5000"
    assert tx_amounts[refund_a["id"]]["related_transaction_id"] == expense_a["id"]
    assert mods["budget"]["monthly_budgets"][0]["overall_limit"] == "5000.0000"
    assert mods["budget"]["savings_goals"][0]["target_amount"] == "10000.0000"
    assert mods["budget"]["savings_contributions"][0]["amount"] == "1000.0000"

    assert mods["reading"]["books"][0]["personal_notes"] == "Private reading reflection"
    assert len(mods["reading"]["progress_logs"]) == 1
    assert len(mods["reading"]["quotes"]) == 1
    assert mods["goals"]["items"][0]["id"] == goal_a["id"]
    assert mods["goals"]["milestones"][0]["id"] == ms_a["id"]
    assert mods["goals"]["vision_board_items"][0]["id"] == vb_a["id"]
    assert len(mods["wellness"]["water_logs"]) == 1
    assert mods["wellness"]["mood_entries"][0]["journal_note"] == "Alice private mood note"
    assert len(mods["wellness"]["breathing_sessions"]) == 1
    assert mods["wellness"]["sleep_logs"][0]["duration_minutes"] == 465
    assert mods["garden"]["profile"]["total_points"] == points_before
    assert len(mods["garden"]["point_events"]) == events_before

    # Garden totals unchanged after export
    db_session.expire_all()
    profile_after = db_session.scalar(
        select(GardenProfile).where(GardenProfile.user_id == user_a["id"])
    )
    assert profile_after.total_points == points_before
    events_after = db_session.scalar(
        select(func.count(GardenPointEvent.id)).where(GardenPointEvent.user_id == user_a["id"])
    )
    assert events_after == events_before

    # 2. ZIP Bundle Export
    zip_resp = client.get("/api/v1/export/bundle?format=zip", headers=headers_a)
    assert zip_resp.status_code == 200
    assert zip_resp.headers["x-content-type-options"] == "nosniff"
    assert zip_resp.headers["content-disposition"].endswith('.zip"')

    with zipfile.ZipFile(io.BytesIO(zip_resp.content), "r") as zf:
        names = set(zf.namelist())
        assert "manifest.json" in names
        assert "tasks.csv" in names
        assert "budget_transactions.csv" in names
        assert "sleep_logs.csv" in names
        manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        assert manifest["export_version"] == "1.0"
        assert "tasks.goal_id" in manifest["relationships"]


def test_export_csv_formula_injection_unicode_empty_and_errors(client):
    headers, _ = _auth_headers(client, email="export.csv@example.com")

    # Empty dataset still returns valid CSV with headers
    empty_csv = client.get("/api/v1/export/csv?module=tasks", headers=headers)
    assert empty_csv.status_code == 200
    assert empty_csv.headers["x-content-type-options"] == "nosniff"
    rows_empty = list(csv.reader(io.StringIO(empty_csv.text)))
    assert len(rows_empty) == 1
    assert "title" in rows_empty[0]

    # Create tasks with dangerous spreadsheet formula prefixes & Unicode
    dangerous_titles = [
        '=HYPERLINK("http://evil.example","Click")',
        "+SUM(A1:A2)",
        "-malicious",
        "@malicious",
        "\tleading_tab",
        "\rleading_cr",
        "Café & 日本語 🌸",
    ]
    for title in dangerous_titles:
        resp = client.post("/api/v1/tasks", headers=headers, json={"title": title})
        assert resp.status_code == 201

    csv_resp = client.get("/api/v1/export/csv?module=tasks", headers=headers)
    assert csv_resp.status_code == 200
    parsed = list(csv.DictReader(io.StringIO(csv_resp.text)))
    exported_titles = [r["title"] for r in parsed]

    assert exported_titles[0] == "'=HYPERLINK(\"http://evil.example\",\"Click\")"
    assert exported_titles[1] == "'+SUM(A1:A2)"
    assert exported_titles[2] == "'-malicious"
    assert exported_titles[3] == "'@malicious"
    assert exported_titles[6] == "Café & 日本語 🌸"

    # Direct sanitizer checks for leading tab and CR (stripped by TaskCreate input cleaner)
    assert sanitize_csv_cell("\tleading_tab") == "'\tleading_tab"
    assert sanitize_csv_cell("\rleading_cr") == "'\rleading_cr"

    # Unsupported module / format -> 422
    bad_mod = client.get("/api/v1/export/csv?module=unknown_mod", headers=headers)
    assert bad_mod.status_code == 422
    assert bad_mod.json()["error"]["code"] == "UNSUPPORTED_EXPORT_MODULE"

    bad_fmt = client.get("/api/v1/export/bundle?format=tar", headers=headers)
    assert bad_fmt.status_code == 422
    assert bad_fmt.json()["error"]["code"] == "UNSUPPORTED_EXPORT_FORMAT"


def test_export_mid_stream_db_failure_does_not_return_partial_200(client):
    headers, _ = _auth_headers(client, email="export.fail@example.com")

    with patch(
        "app.services.export_service._iter_budget_transactions",
        side_effect=RuntimeError("Simulated DB failure"),
    ):
        try:
            resp = client.get("/api/v1/export/json", headers=headers)
            assert resp.status_code == 500
        except RuntimeError:
            # TestClient propagates unhandled server exceptions when raise_server_exceptions=True
            pass
