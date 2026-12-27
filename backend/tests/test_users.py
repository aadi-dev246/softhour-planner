def _register_and_headers(client, email="user1@example.com", name="User One"):
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": name, "email": email, "password": "Password123"},
    )
    assert resp.status_code == 201
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, resp.json()["user"]


def test_get_users_me_requires_auth_and_hides_secrets(client):
    unauth = client.get("/api/v1/users/me")
    assert unauth.status_code == 401

    headers, _ = _register_and_headers(client, email="profile@example.com")
    resp = client.get("/api/v1/users/me", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["email"] == "profile@example.com"
    assert "password_hash" not in data
    assert data["preferences"]["theme"] == "light"


def test_patch_users_me_updates_allowed_fields_and_forbids_protected_fields(client):
    headers, _ = _register_and_headers(client, email="patchme@example.com")

    ok = client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={"display_name": "Aadi Updated", "avatar_key": "lavender"},
    )
    assert ok.status_code == 200
    assert ok.json()["display_name"] == "Aadi Updated"
    assert ok.json()["avatar_key"] == "lavender"

    # Protected account fields must be rejected (extra="forbid" -> 422)
    for forbidden_payload in [
        {"email": "hacked@example.com"},
        {"is_active": False},
        {"password_hash": "fake"},
        {"id": 999},
    ]:
        bad = client.patch("/api/v1/users/me", headers=headers, json=forbidden_payload)
        assert bad.status_code == 422


def test_patch_preferences_validates_iana_timezone_and_persists(client):
    headers, _ = _register_and_headers(client, email="prefs@example.com")

    ok = client.patch(
        "/api/v1/users/me/preferences",
        headers=headers,
        json={
            "theme": "dark",
            "week_start_day": "sunday",
            "time_format": "24h",
            "timezone": "Asia/Kolkata",
            "reduced_motion": True,
            "daily_water_goal_ml": 2500,
        },
    )
    assert ok.status_code == 200
    prefs = ok.json()
    assert prefs["theme"] == "dark"
    assert prefs["week_start_day"] == "sunday"
    assert prefs["time_format"] == "24h"
    assert prefs["timezone"] == "Asia/Kolkata"
    assert prefs["reduced_motion"] is True
    assert prefs["daily_water_goal_ml"] == 2500

    # Verify persistence on GET /users/me
    me = client.get("/api/v1/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["preferences"]["theme"] == "dark"
    assert me.json()["preferences"]["timezone"] == "Asia/Kolkata"

    # Invalid timezone & invalid theme
    bad_tz = client.patch(
        "/api/v1/users/me/preferences",
        headers=headers,
        json={"timezone": "Mars/Olympus"},
    )
    assert bad_tz.status_code == 422

    bad_theme = client.patch(
        "/api/v1/users/me/preferences",
        headers=headers,
        json={"theme": "neon"},
    )
    assert bad_theme.status_code == 422


def test_users_isolation_between_accounts(client):
    headers_a, user_a = _register_and_headers(client, email="alice@example.com", name="Alice")
    headers_b, user_b = _register_and_headers(client, email="bob@example.com", name="Bob")

    client.patch("/api/v1/users/me", headers=headers_a, json={"display_name": "Alice New"})

    me_b = client.get("/api/v1/users/me", headers=headers_b)
    assert me_b.status_code == 200
    assert me_b.json()["id"] == user_b["id"]
    assert me_b.json()["display_name"] == "Bob"
    assert me_b.json()["id"] != user_a["id"]


def test_show_budget_on_dashboard_preference_default_toggle_and_isolation(client):
    headers_a, _ = _register_and_headers(client, email="pref.dash.a@example.com", name="Alice")
    headers_b, _ = _register_and_headers(client, email="pref.dash.b@example.com", name="Bob")

    # Default is False
    me_a = client.get("/api/v1/users/me", headers=headers_a).json()
    assert me_a["preferences"]["show_budget_on_dashboard"] is False

    # Enable
    en = client.patch(
        "/api/v1/users/me/preferences",
        headers=headers_a,
        json={"show_budget_on_dashboard": True},
    )
    assert en.status_code == 200
    assert en.json()["show_budget_on_dashboard"] is True

    # Persists on GET /users/me
    assert client.get("/api/v1/users/me", headers=headers_a).json()["preferences"]["show_budget_on_dashboard"] is True
    # Bob remains False
    assert client.get("/api/v1/users/me", headers=headers_b).json()["preferences"]["show_budget_on_dashboard"] is False

    # Disable
    dis = client.patch(
        "/api/v1/users/me/preferences",
        headers=headers_a,
        json={"show_budget_on_dashboard": False},
    )
    assert dis.status_code == 200
    assert dis.json()["show_budget_on_dashboard"] is False
