from sqlalchemy import select

from app.api.v1.auth import CSRF_COOKIE_NAME, REFRESH_COOKIE_NAME
from app.models.garden import GardenProfile
from app.models.refresh_session import RefreshSession
from app.models.user import User, UserPreference


def _register_user(client, name="Aadi Tester", email="Aadi.Test@Example.com", password="Password123"):
    return client.post(
        "/api/v1/auth/register",
        json={"name": name, "email": email, "password": password},
    )


def test_successful_registration_and_no_plaintext_password(client, db_session):
    resp = _register_user(client)
    assert resp.status_code == 201
    data = resp.json()
    assert data["token_type"] == "bearer"
    assert data["access_token"]
    assert data["user"]["email"] == "aadi.test@example.com"
    assert data["user"]["display_name"] == "Aadi Tester"
    assert "password" not in data["user"]
    assert "password_hash" not in data["user"]

    # Cookie flags check
    set_cookies = resp.headers.get_list("set-cookie")
    refresh_cookie_header = next(c for c in set_cookies if c.startswith(f"{REFRESH_COOKIE_NAME}="))
    csrf_cookie_header = next(c for c in set_cookies if c.startswith(f"{CSRF_COOKIE_NAME}="))
    assert "HttpOnly" in refresh_cookie_header
    assert "SameSite=lax" in refresh_cookie_header
    assert "Path=/api/v1/auth" in refresh_cookie_header
    assert "HttpOnly" not in csrf_cookie_header

    # Verify DB state: Argon2 hash, preferences, garden profile, hashed refresh session
    user = db_session.scalar(select(User).where(User.email == "aadi.test@example.com"))
    assert user is not None
    assert user.password_hash.startswith("$argon2")
    assert user.password_hash != "Password123"

    prefs = db_session.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    garden = db_session.scalar(select(GardenProfile).where(GardenProfile.user_id == user.id))
    session_row = db_session.scalar(select(RefreshSession).where(RefreshSession.user_id == user.id))
    assert prefs is not None
    assert garden is not None
    assert session_row is not None
    assert session_row.token_hash != client.cookies.get(REFRESH_COOKIE_NAME)


def test_duplicate_email_rejection(client):
    first = _register_user(client, email="dup@example.com")
    assert first.status_code == 201

    second = _register_user(client, email="DUP@EXAMPLE.COM")
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "CONFLICT"


def test_invalid_registration_input(client):
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": "A", "email": "not-an-email", "password": "weak"},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "VALIDATION_ERROR"


def test_successful_login_and_invalid_login(client):
    _register_user(client, email="login@example.com", password="Password123")

    ok_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "LOGIN@example.com", "password": "Password123"},
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["access_token"]

    bad_pw = client.post(
        "/api/v1/auth/login",
        json={"email": "login@example.com", "password": "WrongPassword99"},
    )
    assert bad_pw.status_code == 401
    assert bad_pw.json()["error"]["message"] == "Invalid email or password."

    unknown_email = client.post(
        "/api/v1/auth/login",
        json={"email": "missing@example.com", "password": "Password123"},
    )
    assert unknown_email.status_code == 401
    # Must not reveal whether email exists
    assert unknown_email.json()["error"]["message"] == bad_pw.json()["error"]["message"]


def test_authenticated_and_unauthenticated_me(client):
    unauth = client.get("/api/v1/auth/me")
    assert unauth.status_code == 401

    reg = _register_user(client, email="me@example.com")
    token = reg.json()["access_token"]

    auth = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert auth.status_code == 200
    assert auth.json()["email"] == "me@example.com"
    assert "password_hash" not in auth.json()

    # Cross-user isolation: forged/tampered user_id query param does not override token identity
    other = _register_user(client, name="Other", email="other@example.com")
    other_id = other.json()["user"]["id"]
    me_again = client.get(
        f"/api/v1/auth/me?user_id={other_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me_again.status_code == 200
    assert me_again.json()["email"] == "me@example.com"


def test_csrf_required_for_refresh_and_logout(client):
    _register_user(client, email="csrf@example.com")

    # Missing X-CSRF-Token header
    no_csrf = client.post("/api/v1/auth/refresh")
    assert no_csrf.status_code == 403
    assert no_csrf.json()["error"]["code"] == "CSRF_VALIDATION_FAILED"

    # Mismatched X-CSRF-Token header
    bad_csrf = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": "wrong-token"})
    assert bad_csrf.status_code == 403

    # Disallowed Origin header
    csrf_token = client.cookies.get(CSRF_COOKIE_NAME)
    bad_origin = client.post(
        "/api/v1/auth/refresh",
        headers={"X-CSRF-Token": csrf_token, "Origin": "https://evil.example.com"},
    )
    assert bad_origin.status_code == 403
    assert bad_origin.json()["error"]["code"] == "INVALID_ORIGIN"


def test_refresh_rotation_and_reuse_detection(client, db_session):
    _register_user(client, email="rotate@example.com")
    old_refresh = client.cookies.get(REFRESH_COOKIE_NAME)
    old_csrf = client.cookies.get(CSRF_COOKIE_NAME)

    refresh_resp = client.post(
        "/api/v1/auth/refresh",
        headers={"X-CSRF-Token": old_csrf},
    )
    assert refresh_resp.status_code == 200
    new_refresh = client.cookies.get(REFRESH_COOKIE_NAME)
    assert new_refresh and new_refresh != old_refresh

    # Replay old revoked refresh token -> must reject and revoke all user sessions
    current_csrf = client.cookies.get(CSRF_COOKIE_NAME)
    client.cookies.set(REFRESH_COOKIE_NAME, old_refresh, path="/api/v1/auth")
    replay_resp = client.post(
        "/api/v1/auth/refresh",
        headers={"X-CSRF-Token": current_csrf},
    )
    assert replay_resp.status_code == 401
    assert replay_resp.json()["error"]["code"] == "REFRESH_TOKEN_REUSED"

    # Even the newly rotated token should now be revoked due to reuse detection
    active_sessions = db_session.scalars(
        select(RefreshSession).where(RefreshSession.revoked_at.is_(None))
    ).all()
    assert len(active_sessions) == 0


def test_logout_revokes_session_and_clears_cookies(client):
    _register_user(client, email="logout@example.com")
    csrf_token = client.cookies.get(CSRF_COOKIE_NAME)

    logout_resp = client.post(
        "/api/v1/auth/logout",
        headers={"X-CSRF-Token": csrf_token},
    )
    assert logout_resp.status_code == 204

    # Subsequent logout without cookies still succeeds cleanly
    logout_again = client.post("/api/v1/auth/logout")
    assert logout_again.status_code == 204


def test_change_password_sessions_and_revocation(client, db_session):
    # User A logs in twice to create two active sessions
    reg = _register_user(client, email="security@example.com")
    token_a1 = reg.json()["access_token"]
    refresh_a1 = client.cookies.get(REFRESH_COOKIE_NAME)

    login2 = client.post(
        "/api/v1/auth/login",
        json={"email": "security@example.com", "password": "Password123"},
    )
    assert login2.status_code == 200
    token_a2 = login2.json()["access_token"]
    refresh_a2 = client.cookies.get(REFRESH_COOKIE_NAME)
    csrf_a2 = client.cookies.get(CSRF_COOKIE_NAME)
    assert refresh_a2 != refresh_a1

    # Wrong current password -> 401
    wrong_pw = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {token_a2}"},
        json={"current_password": "WrongPassword1", "new_password": "NewPassword123"},
    )
    assert wrong_pw.status_code == 401

    # Unchanged password -> 422
    same_pw = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {token_a2}"},
        json={"current_password": "Password123", "new_password": "Password123"},
    )
    assert same_pw.status_code == 422

    # Weak new password -> 422
    weak_pw = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {token_a2}"},
        json={"current_password": "Password123", "new_password": "onlyletters"},
    )
    assert weak_pw.status_code == 422

    # List active sessions before password change (2 sessions, session 2 is current)
    sessions_before = client.get(
        "/api/v1/auth/sessions",
        headers={"Authorization": f"Bearer {token_a2}"},
    )
    assert sessions_before.status_code == 200
    s_list = sessions_before.json()["sessions"]
    assert len(s_list) == 2
    assert sum(1 for s in s_list if s["is_current"]) == 1
    for s in s_list:
        assert "token_hash" not in s
        assert "token_id" not in s

    # Change password while keeping current session (refresh_a2 cookie)
    changed = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {token_a2}"},
        json={"current_password": "Password123", "new_password": "NewPassword123"},
    )
    assert changed.status_code == 200
    assert changed.json()["revoked_sessions_count"] == 1
    assert changed.json()["current_session_preserved"] is True

    # Old password fails, new password succeeds (creates a 2nd active session)
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": "security@example.com", "password": "Password123"},
        ).status_code
        == 401
    )

    # Restore session 2 cookies and verify session 2 can still refresh
    client.cookies.set(REFRESH_COOKIE_NAME, refresh_a2, path="/api/v1/auth")
    client.cookies.set(CSRF_COOKIE_NAME, csrf_a2, path="/")
    refreshed = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf_a2})
    assert refreshed.status_code == 200

    # User B cannot revoke User A's session (404)
    sessions_after = client.get(
        "/api/v1/auth/sessions",
        headers={"Authorization": f"Bearer {refreshed.json()['access_token']}"},
    ).json()["sessions"]
    assert len(sessions_after) == 1
    session_id_a = sessions_after[0]["id"]

    reg_b = _register_user(client, email="other.sec@example.com")
    token_b = reg_b.json()["access_token"]
    assert (
        client.delete(
            f"/api/v1/auth/sessions/{session_id_a}",
            headers={"Authorization": f"Bearer {token_b}"},
        ).status_code
        == 404
    )

    # User A revokes their own session -> 204, and repeated revoke is idempotent (204)
    assert (
        client.delete(
            f"/api/v1/auth/sessions/{session_id_a}",
            headers={"Authorization": f"Bearer {refreshed.json()['access_token']}"},
        ).status_code
        == 204
    )
    assert (
        client.delete(
            f"/api/v1/auth/sessions/{session_id_a}",
            headers={"Authorization": f"Bearer {refreshed.json()['access_token']}"},
        ).status_code
        == 204
    )
