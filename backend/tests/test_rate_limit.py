from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

from app.core.rate_limit import SlidingWindowRateLimiter, resolve_client_ip


def _make_request(host: str | None, xff: str | None = None):
    headers = {}
    if xff is not None:
        headers["x-forwarded-for"] = xff
    client = SimpleNamespace(host=host) if host is not None else None
    return SimpleNamespace(client=client, headers=headers)


def test_sliding_window_limits_boundary_retry_after_and_reset():
    now = [100.0]
    limiter = SlidingWindowRateLimiter(clock=lambda: now[0])

    # Below and exact limit (5 requests)
    for _ in range(5):
        allowed, retry = limiter.check("register:203.0.113.10", max_requests=5, window_seconds=60)
        assert allowed is True
        assert retry == 0

    # Above limit -> blocked with Retry-After
    allowed, retry = limiter.check("register:203.0.113.10", max_requests=5, window_seconds=60)
    assert allowed is False
    assert retry == 60

    # Independent IP bucket remains unaffected
    allowed_other, _ = limiter.check("register:203.0.113.11", max_requests=5, window_seconds=60)
    assert allowed_other is True

    # Advance past window -> resets cleanly (no permanent lockout)
    now[0] = 161.0
    allowed_after, _ = limiter.check("register:203.0.113.10", max_requests=5, window_seconds=60)
    assert allowed_after is True


def test_sliding_window_concurrency_safety():
    limiter = SlidingWindowRateLimiter(clock=lambda: 500.0)

    def attempt(_):
        return limiter.check("login:198.51.100.4", max_requests=10, window_seconds=60)[0]

    with ThreadPoolExecutor(max_workers=8) as pool:
        outcomes = list(pool.map(attempt, range(25)))

    assert sum(1 for ok in outcomes if ok) == 10
    assert sum(1 for ok in outcomes if not ok) == 15


def test_resolve_client_ip_trusted_proxy_and_forged_headers():
    # Untrusted direct client forging X-Forwarded-For -> ignored
    forged = _make_request("198.51.100.25", "203.0.113.99")
    assert resolve_client_ip(forged, "172.16.0.0/12") == "198.51.100.25"

    # Trusted proxy with single forwarded client IP
    trusted = _make_request("172.18.0.5", "203.0.113.42")
    assert resolve_client_ip(trusted, "172.16.0.0/12") == "203.0.113.42"

    # Trusted proxy with forged left-hand hop + real client hop
    multi = _make_request("172.18.0.5", "1.2.3.4, 203.0.113.42, 172.18.0.2")
    assert resolve_client_ip(multi, "172.16.0.0/12") == "203.0.113.42"

    # Missing or malformed client IP
    assert resolve_client_ip(_make_request(None), "172.16.0.0/12") == "unknown"
    assert resolve_client_ip(_make_request("not-an-ip"), "172.16.0.0/12") == "unknown"
    assert resolve_client_ip(_make_request("172.18.0.5", "bad-ip"), "172.16.0.0/12") == "172.18.0.5"


def test_resolve_client_ip_narrow_default_rejects_unrelated_private_networks():
    # Safe default 127.0.0.1 trusts loopback proxy only, rejecting unrelated RFC1918 networks
    loopback_req = _make_request("127.0.0.1", "203.0.113.55")
    assert resolve_client_ip(loopback_req, "127.0.0.1") == "203.0.113.55"

    for private_peer in ("172.18.0.5", "10.0.0.8"):
        forged_private = _make_request(private_peer, "203.0.113.99")
        assert resolve_client_ip(forged_private, "127.0.0.1") == private_peer

    # Exact /32 proxy IP trusts only that proxy, not sibling containers
    exact_proxy = _make_request("172.24.0.4", "203.0.113.77")
    assert resolve_client_ip(exact_proxy, "127.0.0.1,172.24.0.4/32") == "203.0.113.77"
    sibling = _make_request("172.24.0.9", "203.0.113.77")
    assert resolve_client_ip(sibling, "127.0.0.1,172.24.0.4/32") == "172.24.0.9"


def test_login_and_register_rate_limiting_http_429_and_success_preserved(client):
    # Register limit is 5/min
    for idx in range(5):
        resp = client.post(
            "/api/v1/auth/register",
            json={
                "name": f"User {idx}",
                "email": f"rl_{idx}@example.com",
                "password": "StrongPassword123!",
            },
        )
        assert resp.status_code == 201
        assert "access_token" in resp.json()

    blocked_reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "User 6",
            "email": "rl_6@example.com",
            "password": "StrongPassword123!",
        },
    )
    assert blocked_reg.status_code == 429
    assert blocked_reg.json()["error"]["code"] == "RATE_LIMITED"
    assert int(blocked_reg.headers["Retry-After"]) >= 1

    # Login limit is 10/min (independent bucket from register, no user enumeration)
    for _ in range(10):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "rl_0@example.com", "password": "WrongPassword999!"},
        )
        assert resp.status_code == 401

    blocked_login = client.post(
        "/api/v1/auth/login",
        json={"email": "rl_0@example.com", "password": "StrongPassword123!"},
    )
    assert blocked_login.status_code == 429
    assert blocked_login.json()["error"]["code"] == "RATE_LIMITED"
    assert int(blocked_login.headers["Retry-After"]) >= 1
