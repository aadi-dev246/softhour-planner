def _auth_headers(client, email="caluser@example.com", tz="UTC"):
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": "Cal User", "email": email, "password": "Password123"},
    )
    assert resp.status_code == 201
    headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}
    if tz != "UTC":
        pref = client.patch(
            "/api/v1/users/me/preferences",
            headers=headers,
            json={"timezone": tz},
        )
        assert pref.status_code == 200
    return headers


def test_calendar_crud_overlap_and_due_tasks(client):
    headers = _auth_headers(client)

    # Create an event that starts before the query range and overlaps into it
    ev1 = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Overlapping Retreat",
            "start_at": "2026-12-23T22:00:00Z",
            "end_at": "2026-12-24T03:00:00Z",
            "color_tag": "sage",
        },
    )
    assert ev1.status_code == 201

    # Create an all-day event inside the range
    ev2 = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Quiet Solstice",
            "start_at": "2026-12-24T00:00:00Z",
            "end_at": "2026-12-24T23:59:59Z",
            "all_day": True,
        },
    )
    assert ev2.status_code == 201

    # Create a due task on 2026-12-24
    task_resp = client.post(
        "/api/v1/tasks",
        headers=headers,
        json={"title": "Wrap gifts", "due_date": "2026-12-24"},
    )
    assert task_resp.status_code == 201

    # Query 2026-12-24 only -> must include both ev1 (overlapping) and ev2, plus due_tasks
    listed = client.get(
        "/api/v1/calendar/events?start=2026-12-24T00:00:00Z&end=2026-12-24T23:59:59Z",
        headers=headers,
    )
    assert listed.status_code == 200
    body = listed.json()
    assert len(body["events"]) == 2
    assert body["events"][0]["start_at"].endswith("Z")
    assert len(body["due_tasks"]) == 1
    assert body["due_tasks"][0]["title"] == "Wrap gifts"

    # Update & delete
    upd = client.patch(
        f"/api/v1/calendar/events/{ev2.json()['id']}",
        headers=headers,
        json={"title": "Winter Solstice"},
    )
    assert upd.status_code == 200
    assert upd.json()["title"] == "Winter Solstice"

    assert client.delete(f"/api/v1/calendar/events/{ev2.json()['id']}", headers=headers).status_code == 204


def test_calendar_timezone_conversion_and_dst_safety(client):
    headers = _auth_headers(client, email="dst@example.com", tz="America/New_York")

    # Naive local winter time (EST = UTC-5) -> stored & returned as UTC (+5h)
    ev = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Morning Coffee",
            "start_at": "2026-01-15T09:00:00",
            "end_at": "2026-01-15T10:00:00",
        },
    )
    assert ev.status_code == 201
    assert ev.json()["start_at"].startswith("2026-01-15T14:00:00")
    assert ev.json()["end_at"].startswith("2026-01-15T15:00:00")

    # Nonexistent spring-forward time (2026-03-08 02:30 in America/New_York) -> 422
    nonexistent = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Ghost Hour",
            "start_at": "2026-03-08T02:30:00",
            "end_at": "2026-03-08T03:30:00",
        },
    )
    assert nonexistent.status_code == 422
    assert nonexistent.json()["error"]["code"] == "INVALID_LOCAL_TIME"

    # Ambiguous fall-back time without offset (2026-11-01 01:30 in America/New_York) -> 422
    ambiguous = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Ambiguous Hour",
            "start_at": "2026-11-01T01:30:00",
            "end_at": "2026-11-01T02:30:00",
        },
    )
    assert ambiguous.status_code == 422
    assert ambiguous.json()["error"]["code"] == "AMBIGUOUS_LOCAL_TIME"

    # Invalid range (end < start) -> 422
    bad_range = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Backwards",
            "start_at": "2026-01-15T12:00:00Z",
            "end_at": "2026-01-15T11:00:00Z",
        },
    )
    assert bad_range.status_code == 422


def test_calendar_cross_user_isolation(client):
    headers_a = _auth_headers(client, email="alice.c@example.com")
    headers_b = _auth_headers(client, email="bob.c@example.com")

    ev = client.post(
        "/api/v1/calendar/events",
        headers=headers_a,
        json={
            "title": "Alice Private",
            "start_at": "2026-12-24T10:00:00Z",
            "end_at": "2026-12-24T11:00:00Z",
        },
    ).json()
    eid = ev["id"]

    assert client.patch(f"/api/v1/calendar/events/{eid}", headers=headers_b, json={"title": "Hijack"}).status_code == 404
    assert client.delete(f"/api/v1/calendar/events/{eid}", headers=headers_b).status_code == 404


def test_recurring_daily_and_weekly_with_interval_and_limits(client):
    headers = _auth_headers(client, email="rec.daily@example.com")

    # Daily every 2 days, count=3, end_date far away -> stops at count=3
    daily = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Water Plants",
            "start_at": "2026-06-01T08:00:00Z",
            "end_at": "2026-06-01T08:30:00Z",
            "recurrence_frequency": "daily",
            "recurrence_interval": 2,
            "recurrence_count": 3,
            "recurrence_end_date": "2026-06-30",
        },
    )
    assert daily.status_code == 201, daily.text
    assert daily.json()["is_recurring"] is True

    r1 = client.get(
        "/api/v1/calendar/events?start=2026-06-01T00:00:00Z&end=2026-06-15T23:59:59Z",
        headers=headers,
    )
    assert r1.status_code == 200
    occ_dates = [e["occurrence_date"] for e in r1.json()["events"]]
    assert occ_dates == ["2026-06-01", "2026-06-03", "2026-06-05"]
    assert all(e["is_recurring"] is True and e["is_exception"] is False for e in r1.json()["events"])

    # Weekly on Mon(0) and Wed(2) every 2 weeks, end_date stops before count=10
    weekly = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Studio Review",
            "start_at": "2026-06-01T10:00:00Z",  # 2026-06-01 is Monday (0)
            "end_at": "2026-06-01T11:00:00Z",
            "recurrence_frequency": "weekly",
            "recurrence_interval": 2,
            "recurrence_days_of_week": [0, 2],
            "recurrence_end_date": "2026-06-17",
            "recurrence_count": 10,
        },
    )
    assert weekly.status_code == 201, weekly.text

    r2 = client.get(
        "/api/v1/calendar/events?start=2026-06-01T00:00:00Z&end=2026-06-30T23:59:59Z",
        headers=headers,
    )
    assert r2.status_code == 200
    weekly_dates = [e["occurrence_date"] for e in r2.json()["events"] if e["title"] == "Studio Review"]
    assert weekly_dates == ["2026-06-01", "2026-06-03", "2026-06-15", "2026-06-17"]

    # Weekly without explicit days_of_week defaults to start_at weekday (Friday=4 for 2026-06-05)
    weekly_default = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Friday Wrap",
            "start_at": "2026-06-05T16:00:00Z",
            "end_at": "2026-06-05T16:30:00Z",
            "recurrence_frequency": "weekly",
            "recurrence_count": 2,
        },
    )
    assert weekly_default.status_code == 201
    r3 = client.get(
        "/api/v1/calendar/events?start=2026-06-01T00:00:00Z&end=2026-06-20T23:59:59Z",
        headers=headers,
    )
    friday_dates = [e["occurrence_date"] for e in r3.json()["events"] if e["title"] == "Friday Wrap"]
    assert friday_dates == ["2026-06-05", "2026-06-12"]


def test_recurring_monthly_clamping_and_yearly_leap_day(client):
    headers = _auth_headers(client, email="rec.clamp@example.com")

    # Monthly on Jan 31 -> Jan 31, Feb 28 (2026 non-leap), Mar 31, Apr 30
    m = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Month End Check",
            "start_at": "2026-01-31T09:00:00Z",
            "end_at": "2026-01-31T09:30:00Z",
            "recurrence_frequency": "monthly",
            "recurrence_count": 4,
        },
    )
    assert m.status_code == 201

    r_jan_mar = client.get(
        "/api/v1/calendar/events?start=2026-01-30T00:00:00Z&end=2026-04-01T23:59:59Z",
        headers=headers,
    ).json()["events"]
    r_apr = client.get(
        "/api/v1/calendar/events?start=2026-04-02T00:00:00Z&end=2026-05-05T23:59:59Z",
        headers=headers,
    ).json()["events"]
    m_dates = [e["occurrence_date"] for e in r_jan_mar + r_apr]
    assert m_dates == ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]

    # Yearly on Feb 29 (2024 leap) -> Feb 28 in 2025 & 2026, Feb 29 in 2028
    y = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Leap Anniversary",
            "start_at": "2024-02-29T12:00:00Z",
            "end_at": "2024-02-29T13:00:00Z",
            "recurrence_frequency": "yearly",
        },
    )
    assert y.status_code == 201

    r_2025 = client.get(
        "/api/v1/calendar/events?start=2025-02-27T00:00:00Z&end=2025-03-02T23:59:59Z",
        headers=headers,
    ).json()["events"]
    assert [e["occurrence_date"] for e in r_2025] == ["2025-02-28"]

    r_2028 = client.get(
        "/api/v1/calendar/events?start=2028-02-27T00:00:00Z&end=2028-03-02T23:59:59Z",
        headers=headers,
    ).json()["events"]
    assert [e["occurrence_date"] for e in r_2028] == ["2028-02-29"]


def test_recurring_validation_and_range_limit(client):
    headers = _auth_headers(client, email="rec.val@example.com")

    # Non-recurring event cannot carry recurrence limits/weekdays
    bad_none = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Invalid None",
            "start_at": "2026-06-01T10:00:00Z",
            "end_at": "2026-06-01T11:00:00Z",
            "recurrence_frequency": "none",
            "recurrence_count": 3,
        },
    )
    assert bad_none.status_code == 422

    # Daily event cannot specify recurrence_days_of_week
    bad_days = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Invalid Daily Days",
            "start_at": "2026-06-01T10:00:00Z",
            "end_at": "2026-06-01T11:00:00Z",
            "recurrence_frequency": "daily",
            "recurrence_days_of_week": [0, 2],
        },
    )
    assert bad_days.status_code == 422

    # Duplicate or out-of-range weekday
    bad_dup = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Dup Days",
            "start_at": "2026-06-01T10:00:00Z",
            "end_at": "2026-06-01T11:00:00Z",
            "recurrence_frequency": "weekly",
            "recurrence_days_of_week": [1, 1],
        },
    )
    assert bad_dup.status_code == 422

    # Range > 93 days rejected with 422 DATE_RANGE_TOO_LARGE
    too_wide = client.get(
        "/api/v1/calendar/events?start=2026-01-01T00:00:00Z&end=2026-05-01T00:00:00Z",
        headers=headers,
    )
    assert too_wide.status_code == 422
    assert too_wide.json()["error"]["code"] == "DATE_RANGE_TOO_LARGE"


def test_recurring_dst_transitions_america_new_york(client):
    headers = _auth_headers(client, email="rec.dst@example.com", tz="America/New_York")

    # Spring-forward: 2026-03-08 at 02:00 AM jumps to 03:00 AM.
    # Daily 02:30 local -> on 2026-03-07 it is 07:30Z (EST, UTC-5);
    # on 2026-03-08 nonexistent 02:30 shifts forward to 03:30 EDT = 07:30Z.
    spring = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Early Bird",
            "start_at": "2026-03-07T02:30:00",
            "end_at": "2026-03-07T03:00:00",
            "recurrence_frequency": "daily",
            "recurrence_count": 3,
        },
    )
    assert spring.status_code == 201, spring.text

    spring_res = client.get(
        "/api/v1/calendar/events?start=2026-03-07T00:00:00Z&end=2026-03-10T23:59:59Z",
        headers=headers,
    ).json()["events"]
    assert [(e["occurrence_date"], e["start_at"]) for e in spring_res] == [
        ("2026-03-07", "2026-03-07T07:30:00Z"),
        ("2026-03-08", "2026-03-08T07:30:00Z"),
        ("2026-03-09", "2026-03-09T06:30:00Z"),
    ]

    # Fall-back: 2026-11-01 at 02:00 AM falls back to 01:00 AM.
    # Daily 01:30 local -> on 2026-11-01 fold=0 chooses first occurrence (EDT, UTC-4) = 05:30Z.
    fall = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Night Shift",
            "start_at": "2026-10-31T01:30:00",
            "end_at": "2026-10-31T02:00:00",
            "recurrence_frequency": "daily",
            "recurrence_count": 3,
        },
    )
    assert fall.status_code == 201, fall.text

    fall_res = client.get(
        "/api/v1/calendar/events?start=2026-10-31T00:00:00Z&end=2026-11-03T23:59:59Z",
        headers=headers,
    ).json()["events"]
    assert [(e["occurrence_date"], e["start_at"]) for e in fall_res] == [
        ("2026-10-31", "2026-10-31T05:30:00Z"),
        ("2026-11-01", "2026-11-01T05:30:00Z"),
        ("2026-11-02", "2026-11-02T06:30:00Z"),
    ]


def test_recurring_exceptions_cancel_modify_move_and_scope_rules(client):
    headers = _auth_headers(client, email="rec.exc@example.com")

    ev = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Daily Standup",
            "start_at": "2026-05-01T09:00:00Z",
            "end_at": "2026-05-01T10:00:00Z",
            "recurrence_frequency": "daily",
            "recurrence_count": 5,
        },
    )
    assert ev.status_code == 201
    eid = ev.json()["id"]

    # Missing scope on PATCH/DELETE -> 422 MISSING_RECURRENCE_SCOPE
    no_scope_patch = client.patch(f"/api/v1/calendar/events/{eid}", headers=headers, json={"title": "X"})
    assert no_scope_patch.status_code == 422
    assert no_scope_patch.json()["error"]["code"] == "MISSING_RECURRENCE_SCOPE"

    no_scope_del = client.delete(f"/api/v1/calendar/events/{eid}", headers=headers)
    assert no_scope_del.status_code == 422
    assert no_scope_del.json()["error"]["code"] == "MISSING_RECURRENCE_SCOPE"

    # Move 2026-05-02 occurrence to 2026-05-03T14:00:00Z with modified title
    move_res = client.patch(
        f"/api/v1/calendar/events/{eid}",
        headers=headers,
        json={
            "scope": "this_occurrence",
            "occurrence_date": "2026-05-02",
            "title": "Moved Standup",
            "start_at": "2026-05-03T14:00:00Z",
            "end_at": "2026-05-03T15:00:00Z",
        },
    )
    assert move_res.status_code == 200, move_res.text
    assert move_res.json()["is_exception"] is True
    assert move_res.json()["occurrence_date"] == "2026-05-02"

    # Cancel 2026-05-04 occurrence
    cancel_res = client.delete(
        f"/api/v1/calendar/events/{eid}?scope=this_occurrence&occurrence_date=2026-05-04",
        headers=headers,
    )
    assert cancel_res.status_code == 204

    items = client.get(
        "/api/v1/calendar/events?start=2026-05-01T00:00:00Z&end=2026-05-06T23:59:59Z",
        headers=headers,
    ).json()["events"]

    # May 2 must NOT appear at 09:00; May 4 must NOT appear; May 3 has both regular & moved
    assert [(e["occurrence_date"], e["start_at"], e["title"], e["is_exception"]) for e in items] == [
        ("2026-05-01", "2026-05-01T09:00:00Z", "Daily Standup", False),
        ("2026-05-03", "2026-05-03T09:00:00Z", "Daily Standup", False),
        ("2026-05-02", "2026-05-03T14:00:00Z", "Moved Standup", True),
        ("2026-05-05", "2026-05-05T09:00:00Z", "Daily Standup", False),
    ]

    # Update all_events title: non-overridden occurrences get new title, moved retains override
    all_patch = client.patch(
        f"/api/v1/calendar/events/{eid}",
        headers=headers,
        json={"scope": "all_events", "title": "Team Sync"},
    )
    assert all_patch.status_code == 200
    items_after = client.get(
        "/api/v1/calendar/events?start=2026-05-01T00:00:00Z&end=2026-05-06T23:59:59Z",
        headers=headers,
    ).json()["events"]
    titles = [e["title"] for e in items_after]
    assert titles == ["Team Sync", "Team Sync", "Moved Standup", "Team Sync"]

    # Delete all_events removes entire series and exceptions
    del_all = client.delete(f"/api/v1/calendar/events/{eid}?scope=all_events", headers=headers)
    assert del_all.status_code == 204
    assert (
        client.get(
            "/api/v1/calendar/events?start=2026-05-01T00:00:00Z&end=2026-05-06T23:59:59Z",
            headers=headers,
        ).json()["events"]
        == []
    )


def test_recurring_cross_user_isolation(client):
    headers_a = _auth_headers(client, email="rec.alice@example.com")
    headers_b = _auth_headers(client, email="rec.bob@example.com")

    ev = client.post(
        "/api/v1/calendar/events",
        headers=headers_a,
        json={
            "title": "Alice Recurring",
            "start_at": "2026-07-01T09:00:00Z",
            "end_at": "2026-07-01T10:00:00Z",
            "recurrence_frequency": "daily",
        },
    ).json()
    eid = ev["id"]

    assert (
        client.patch(
            f"/api/v1/calendar/events/{eid}",
            headers=headers_b,
            json={"scope": "this_occurrence", "occurrence_date": "2026-07-02", "title": "Steal"},
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"/api/v1/calendar/events/{eid}?scope=this_occurrence&occurrence_date=2026-07-02",
            headers=headers_b,
        ).status_code
        == 404
    )


def test_moved_occurrence_before_series_anchor_is_discoverable(client):
    headers_a = _auth_headers(client, email="moved.before.a@example.com")
    headers_b = _auth_headers(client, email="moved.before.b@example.com")

    ev_a = client.post(
        "/api/v1/calendar/events",
        headers=headers_a,
        json={
            "title": "Future Series A",
            "start_at": "2026-08-10T09:00:00Z",
            "end_at": "2026-08-10T10:00:00Z",
            "recurrence_frequency": "daily",
            "recurrence_count": 3,
        },
    ).json()
    ev_b = client.post(
        "/api/v1/calendar/events",
        headers=headers_b,
        json={
            "title": "Future Series B",
            "start_at": "2026-08-10T09:00:00Z",
            "end_at": "2026-08-10T10:00:00Z",
            "recurrence_frequency": "daily",
            "recurrence_count": 3,
        },
    ).json()

    # Move 2026-08-11 occurrence to 2026-08-02 (before series anchor 2026-08-10)
    move_a = client.patch(
        f"/api/v1/calendar/events/{ev_a['id']}",
        headers=headers_a,
        json={
            "scope": "this_occurrence",
            "occurrence_date": "2026-08-11",
            "start_at": "2026-08-02T14:00:00Z",
            "end_at": "2026-08-02T15:00:00Z",
        },
    )
    assert move_a.status_code == 200
    client.patch(
        f"/api/v1/calendar/events/{ev_b['id']}",
        headers=headers_b,
        json={
            "scope": "this_occurrence",
            "occurrence_date": "2026-08-11",
            "start_at": "2026-08-02T14:00:00Z",
            "end_at": "2026-08-02T15:00:00Z",
        },
    )

    # Query only 2026-08-01..2026-08-05 (excludes anchor 2026-08-10 and original 2026-08-11)
    early_res = client.get(
        "/api/v1/calendar/events?start=2026-08-01T00:00:00Z&end=2026-08-05T23:59:59Z",
        headers=headers_a,
    ).json()["events"]
    assert len(early_res) == 1
    assert early_res[0]["title"] == "Future Series A"
    assert early_res[0]["occurrence_date"] == "2026-08-11"
    assert early_res[0]["start_at"] == "2026-08-02T14:00:00Z"
    assert early_res[0]["is_exception"] is True

    # Query anchor range 2026-08-09..2026-08-13 -> 2026-08-11 does not reappear at 09:00
    later_res = client.get(
        "/api/v1/calendar/events?start=2026-08-09T00:00:00Z&end=2026-08-13T23:59:59Z",
        headers=headers_a,
    ).json()["events"]
    assert [e["occurrence_date"] for e in later_res] == ["2026-08-10", "2026-08-12"]


def test_reinstate_cancelled_occurrence_without_timestamps_and_dst(client):
    headers = _auth_headers(client, email="reinstate.dst@example.com", tz="America/New_York")

    ev = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Early Bird",
            "start_at": "2026-03-07T02:30:00",
            "end_at": "2026-03-07T03:00:00",
            "recurrence_frequency": "daily",
            "recurrence_count": 3,
        },
    ).json()
    eid = ev["id"]

    # Cancel 2026-03-08 (spring-forward DST day) and 2026-03-09
    assert (
        client.delete(
            f"/api/v1/calendar/events/{eid}?scope=this_occurrence&occurrence_date=2026-03-08",
            headers=headers,
        ).status_code
        == 204
    )
    assert (
        client.delete(
            f"/api/v1/calendar/events/{eid}?scope=this_occurrence&occurrence_date=2026-03-09",
            headers=headers,
        ).status_code
        == 204
    )

    # Reinstate 2026-03-08 without start_at/end_at -> reconstructs DST-safe 03:30 EDT (07:30Z..08:00Z)
    reinstate = client.patch(
        f"/api/v1/calendar/events/{eid}",
        headers=headers,
        json={
            "scope": "this_occurrence",
            "occurrence_date": "2026-03-08",
            "title": "Reinstated Early Bird",
        },
    )
    assert reinstate.status_code == 200, reinstate.text
    r_json = reinstate.json()
    assert r_json["occurrence_date"] == "2026-03-08"
    assert r_json["start_at"] == "2026-03-08T07:30:00Z"
    assert r_json["end_at"] == "2026-03-08T08:00:00Z"
    assert r_json["is_exception"] is True

    # Reinstate 2026-03-09 WITH explicit start_at/end_at -> explicit times take precedence
    reinstate_explicit = client.patch(
        f"/api/v1/calendar/events/{eid}",
        headers=headers,
        json={
            "scope": "this_occurrence",
            "occurrence_date": "2026-03-09",
            "start_at": "2026-03-09T10:00:00",
            "end_at": "2026-03-09T11:00:00",
        },
    )
    assert reinstate_explicit.status_code == 200
    assert reinstate_explicit.json()["start_at"] == "2026-03-09T14:00:00Z"

    items = client.get(
        "/api/v1/calendar/events?start=2026-03-07T00:00:00Z&end=2026-03-10T23:59:59Z",
        headers=headers,
    ).json()["events"]
    assert [(e["occurrence_date"], e["start_at"], e["title"]) for e in items] == [
        ("2026-03-07", "2026-03-07T07:30:00Z", "Early Bird"),
        ("2026-03-08", "2026-03-08T07:30:00Z", "Reinstated Early Bird"),
        ("2026-03-09", "2026-03-09T14:00:00Z", "Early Bird"),
    ]


def test_all_events_update_exception_lifecycle_policy(client):
    headers = _auth_headers(client, email="all.events.policy@example.com")

    ev = client.post(
        "/api/v1/calendar/events",
        headers=headers,
        json={
            "title": "Series",
            "start_at": "2026-09-01T09:00:00Z",
            "end_at": "2026-09-01T10:00:00Z",
            "recurrence_frequency": "daily",
            "recurrence_count": 10,
        },
    ).json()
    eid = ev["id"]

    # Cancel 2026-09-02, modify 2026-09-03, modify 2026-09-06 (Sunday)
    assert (
        client.delete(
            f"/api/v1/calendar/events/{eid}?scope=this_occurrence&occurrence_date=2026-09-02",
            headers=headers,
        ).status_code
        == 204
    )
    assert (
        client.patch(
            f"/api/v1/calendar/events/{eid}",
            headers=headers,
            json={"scope": "this_occurrence", "occurrence_date": "2026-09-03", "title": "Drop Me"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/calendar/events/{eid}",
            headers=headers,
            json={"scope": "this_occurrence", "occurrence_date": "2026-09-06", "title": "Keep Me"},
        ).status_code
        == 200
    )

    # Move entire series anchor forward to 2026-09-05 -> 09-02 & 09-03 removed, 09-06 preserved
    move_series = client.patch(
        f"/api/v1/calendar/events/{eid}",
        headers=headers,
        json={
            "scope": "all_events",
            "start_at": "2026-09-05T11:00:00Z",
            "end_at": "2026-09-05T12:00:00Z",
        },
    )
    assert move_series.status_code == 200

    items1 = client.get(
        "/api/v1/calendar/events?start=2026-09-01T00:00:00Z&end=2026-09-08T23:59:59Z",
        headers=headers,
    ).json()["events"]
    assert [(e["occurrence_date"], e["title"]) for e in items1] == [
        ("2026-09-05", "Series"),
        ("2026-09-06", "Keep Me"),
        ("2026-09-07", "Series"),
        ("2026-09-08", "Series"),
    ]

    # Change recurrence pattern to weekly on Monday (0) only -> 2026-09-06 (Sunday) is no longer valid
    pattern_change = client.patch(
        f"/api/v1/calendar/events/{eid}",
        headers=headers,
        json={
            "scope": "all_events",
            "recurrence_frequency": "weekly",
            "recurrence_days_of_week": [0],
        },
    )
    assert pattern_change.status_code == 200

    items2 = client.get(
        "/api/v1/calendar/events?start=2026-09-01T00:00:00Z&end=2026-09-10T23:59:59Z",
        headers=headers,
    ).json()["events"]
    assert [(e["occurrence_date"], e["title"]) for e in items2] == [
        ("2026-09-07", "Series"),
    ]


def test_get_master_calendar_event_ownership_and_contracts(client):
    headers_a = _auth_headers(client, email="master.a@example.com")
    headers_b = _auth_headers(client, email="master.b@example.com")

    # Recurring series
    rec = client.post(
        "/api/v1/calendar/events",
        headers=headers_a,
        json={
            "title": "Weekly Planning",
            "description": "Master notes",
            "start_at": "2026-10-05T09:00:00Z",
            "end_at": "2026-10-05T10:00:00Z",
            "recurrence_frequency": "weekly",
            "recurrence_interval": 2,
            "recurrence_days_of_week": [0, 2],
            "recurrence_count": 6,
        },
    ).json()
    rec_id = rec["id"]

    # Modify a later occurrence -> master endpoint must still return master anchor
    assert (
        client.patch(
            f"/api/v1/calendar/events/{rec_id}",
            headers=headers_a,
            json={
                "scope": "this_occurrence",
                "occurrence_date": "2026-10-07",
                "title": "Override Oct 7",
                "start_at": "2026-10-08T14:00:00Z",
                "end_at": "2026-10-08T15:00:00Z",
            },
        ).status_code
        == 200
    )

    # 1. Owner retrieves recurring master event
    master_resp = client.get(f"/api/v1/calendar/events/{rec_id}", headers=headers_a)
    assert master_resp.status_code == 200, master_resp.text
    master = master_resp.json()
    assert master["id"] == rec_id
    assert master["title"] == "Weekly Planning"
    assert master["description"] == "Master notes"
    assert master["start_at"] == "2026-10-05T09:00:00Z"
    assert master["end_at"] == "2026-10-05T10:00:00Z"
    assert master["recurrence_frequency"] == "weekly"
    assert master["recurrence_interval"] == 2
    assert master["recurrence_days_of_week"] == [0, 2]
    assert master["recurrence_count"] == 6
    assert master["is_recurring"] is True
    assert master["occurrence_date"] is None
    assert master["is_exception"] is False

    # 2. Non-recurring event retrieval
    one_off = client.post(
        "/api/v1/calendar/events",
        headers=headers_a,
        json={
            "title": "One-Off",
            "start_at": "2026-10-10T12:00:00Z",
            "end_at": "2026-10-10T13:00:00Z",
        },
    ).json()
    one_resp = client.get(f"/api/v1/calendar/events/{one_off['id']}", headers=headers_a)
    assert one_resp.status_code == 200
    assert one_resp.json()["is_recurring"] is False
    assert one_resp.json()["occurrence_date"] is None
    assert one_resp.json()["is_exception"] is False

    # 3. Cross-user isolation, unknown ID, and unauthenticated access
    assert client.get(f"/api/v1/calendar/events/{rec_id}", headers=headers_b).status_code == 404
    assert client.get("/api/v1/calendar/events/99999999", headers=headers_a).status_code == 404
    assert client.get(f"/api/v1/calendar/events/{rec_id}").status_code == 401
