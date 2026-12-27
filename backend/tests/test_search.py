def _auth_headers(client, *, email: str, name: str = "Search User"):
    reg = client.post(
        "/api/v1/auth/register",
        json={"name": name, "email": email, "password": "Password123"},
    )
    assert reg.status_code == 201
    return {"Authorization": f"Bearer {reg.json()['access_token']}"}


def test_search_requires_auth(client):
    resp = client.get("/api/v1/search?q=study")
    assert resp.status_code == 401


def test_search_query_and_limit_validation(client):
    headers = _auth_headers(client, email="search.val@example.com")

    # Missing q -> 422
    assert client.get("/api/v1/search", headers=headers).status_code == 422
    # Shorter than 2 chars -> 422
    assert client.get("/api/v1/search?q=a", headers=headers).status_code == 422
    # Whitespace-only -> 422
    assert client.get("/api/v1/search?q=%20%20%20", headers=headers).status_code == 422
    # Whitespace padded to < 2 chars -> 422
    assert client.get("/api/v1/search?q=%20a%20", headers=headers).status_code == 422
    # Longer than 100 chars -> 422
    assert client.get(f"/api/v1/search?q={'x' * 101}", headers=headers).status_code == 422
    # Invalid limits -> 422
    assert client.get("/api/v1/search?q=study&limit=0", headers=headers).status_code == 422
    assert client.get("/api/v1/search?q=study&limit=11", headers=headers).status_code == 422

    # Valid min/max limits
    assert client.get("/api/v1/search?q=study&limit=1", headers=headers).status_code == 200
    assert client.get("/api/v1/search?q=study&limit=10", headers=headers).status_code == 200


def test_search_all_categories_fields_limits_ordering_and_empty(client):
    headers = _auth_headers(client, email="search.all@example.com")

    # Seed 6 matching tasks to verify default limit=5 and deterministic ordering
    for i in range(6):
        assert (
            client.post(
                "/api/v1/tasks",
                headers=headers,
                json={"title": f"Study Session {i + 1}", "due_date": "2026-12-28"},
            ).status_code
            == 201
        )

    assert (
        client.post(
            "/api/v1/habits",
            headers=headers,
            json={"title": "Daily Study Habit", "frequency_type": "daily"},
        ).status_code
        == 201
    )
    # Recurring calendar event (must return master record, never expanded series)
    assert (
        client.post(
            "/api/v1/calendar/events",
            headers=headers,
            json={
                "title": "Weekly Study Group",
                "start_at": "2026-12-01T10:00:00Z",
                "end_at": "2026-12-01T11:00:00Z",
                "recurrence_frequency": "weekly",
                "recurrence_interval": 1,
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/reading/books",
            headers=headers,
            json={
                "title": "Deep Focus",
                "author": "Study Author",
                "personal_notes": "Secret note",
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/goals",
            headers=headers,
            json={"title": "Finish Study Plan"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/vision-board",
            headers=headers,
            json={"title": "Cozy Study Desk", "theme_group": "Focus"},
        ).status_code
        == 201
    )

    resp = client.get("/api/v1/search?q=%20study%20", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["query"] == "study"
    res = data["results"]

    # Default limit=5 on tasks, 1 on each of the other 5 categories -> total = 10
    assert len(res["tasks"]) == 5
    assert len(res["habits"]) == 1
    assert len(res["calendar_events"]) == 1
    assert len(res["reading_books"]) == 1
    assert len(res["goals"]) == 1
    assert len(res["vision_board_items"]) == 1
    assert data["total"] == 10

    # Deterministic ordering (id desc when updated_at equal/monotonic)
    task_ids = [t["id"] for t in res["tasks"]]
    assert task_ids == sorted(task_ids, reverse=True)

    # Exact approved fields only
    assert set(res["tasks"][0].keys()) == {"id", "title", "status", "due_date"}
    assert set(res["habits"][0].keys()) == {"id", "title", "frequency_type"}
    assert set(res["calendar_events"][0].keys()) == {"id", "title", "start_at"}
    assert set(res["reading_books"][0].keys()) == {"id", "title", "author", "status"}
    assert set(res["goals"][0].keys()) == {"id", "title", "status"}
    assert set(res["vision_board_items"][0].keys()) == {"id", "title", "theme_group"}

    # Limit=2 respects per-category limit
    lim2 = client.get("/api/v1/search?q=study&limit=2", headers=headers).json()
    assert len(lim2["results"]["tasks"]) == 2
    assert lim2["total"] == 7

    # Unmatched query returns empty arrays and total=0
    empty = client.get("/api/v1/search?q=zzznomatchzzz", headers=headers).json()
    assert empty["total"] == 0
    for cat_list in empty["results"].values():
        assert cat_list == []


def test_search_privacy_boundaries_isolation_and_wildcards(client):
    headers_a = _auth_headers(client, email="search.priv.a@example.com")
    headers_b = _auth_headers(client, email="search.priv.b@example.com")

    # Private / excluded records containing keyword "orchid" for User A
    client.post(
        "/api/v1/reading/books",
        headers=headers_a,
        json={"title": "Neutral Title", "personal_notes": "orchid private reading note"},
    )
    cats_a = client.get("/api/v1/budget/categories", headers=headers_a).json()
    exp_cat = next(c["id"] for c in cats_a if c["type"] == "expense")
    client.post(
        "/api/v1/budget/transactions",
        headers=headers_a,
        json={
            "type": "expense",
            "category_id": exp_cat,
            "amount": "99.00",
            "transaction_date": "2026-12-25",
            "description": "orchid budget transaction",
        },
    )
    client.put(
        "/api/v1/wellness/moods/2026-12-25",
        headers=headers_a,
        json={"mood_level": "good", "journal_note": "orchid private mood"},
    )
    client.post(
        "/api/v1/wellness/sleep",
        headers=headers_a,
        json={
            "sleep_date": "2026-12-25",
            "bedtime_at": "2026-12-24T23:00:00Z",
            "wake_at": "2026-12-25T07:00:00Z",
        },
    )

    # User B has a matching task that User A must NEVER see
    client.post("/api/v1/tasks", headers=headers_b, json={"title": "orchid bob task"})

    priv_resp = client.get("/api/v1/search?q=orchid", headers=headers_a).json()
    assert priv_resp["total"] == 0
    assert "budget" not in priv_resp["results"]
    assert "moods" not in priv_resp["results"]
    assert "sleep" not in priv_resp["results"]

    # Special characters & SQL LIKE wildcards (% and _) must be escaped safely
    client.post("/api/v1/tasks", headers=headers_a, json={"title": "100% Focus_Check"})
    client.post("/api/v1/tasks", headers=headers_a, json={"title": "1000 FocusXCheck"})

    pct_resp = client.get("/api/v1/search?q=100%25", headers=headers_a).json()
    assert len(pct_resp["results"]["tasks"]) == 1
    assert pct_resp["results"]["tasks"][0]["title"] == "100% Focus_Check"

    und_resp = client.get("/api/v1/search?q=Focus_Check", headers=headers_a).json()
    assert len(und_resp["results"]["tasks"]) == 1
    assert und_resp["results"]["tasks"][0]["title"] == "100% Focus_Check"
