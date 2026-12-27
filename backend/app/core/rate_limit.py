import ipaddress
import math
import threading
import time
from collections import deque
from typing import Callable

from fastapi import Request

from app.core.config import settings
from app.core.exceptions import RateLimitExceededError


def parse_trusted_networks(raw: str) -> list[ipaddress.IPv4Network | ipaddress.IPv6Network]:
    """Parse comma-separated IP/CIDR entries into network objects, skipping malformed entries."""
    networks: list[ipaddress.IPv4Network | ipaddress.IPv6Network] = []
    for part in (raw or "").split(","):
        token = part.strip()
        if not token:
            continue
        try:
            networks.append(ipaddress.ip_network(token, strict=False))
        except ValueError:
            continue
    return networks


def is_trusted_proxy(
    ip_str: str | None,
    trusted_networks: list[ipaddress.IPv4Network | ipaddress.IPv6Network],
) -> bool:
    if not ip_str or not trusted_networks:
        return False
    try:
        addr = ipaddress.ip_address(ip_str.strip())
    except ValueError:
        return False
    return any(addr in net for net in trusted_networks)


def resolve_client_ip(request: Request, trusted_proxy_raw: str | None = None) -> str:
    """Resolve the client IP safely, trusting X-Forwarded-For only from configured proxies."""
    direct_host = request.client.host if request.client else None
    if not direct_host:
        return "unknown"
    try:
        direct_addr = ipaddress.ip_address(direct_host.strip())
    except ValueError:
        return "unknown"

    raw_trusted = settings.TRUSTED_PROXY_IPS if trusted_proxy_raw is None else trusted_proxy_raw
    trusted_nets = parse_trusted_networks(raw_trusted)
    if not any(direct_addr in net for net in trusted_nets):
        return str(direct_addr)

    xff = request.headers.get("x-forwarded-for", "")
    if not xff.strip():
        return str(direct_addr)

    # Walk right-to-left: the first valid IP not in trusted_nets is the real client IP.
    parts = [p.strip() for p in xff.split(",") if p.strip()]
    for candidate in reversed(parts):
        try:
            addr = ipaddress.ip_address(candidate)
        except ValueError:
            return str(direct_addr)
        if not any(addr in net for net in trusted_nets):
            return str(addr)

    # All hops in X-Forwarded-For were trusted proxies; return leftmost valid IP.
    try:
        return str(ipaddress.ip_address(parts[0]))
    except ValueError:
        return str(direct_addr)


class SlidingWindowRateLimiter:
    """Thread-safe sliding-window rate limiter with injectable clock for deterministic tests."""

    def __init__(self, clock: Callable[[], float] | None = None) -> None:
        self._clock = clock or time.monotonic
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = {}

    def check(self, key: str, max_requests: int, window_seconds: int) -> tuple[bool, int]:
        if max_requests <= 0 or window_seconds <= 0:
            return True, 0
        now = self._clock()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = deque()
                self._buckets[key] = bucket
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                retry_after = max(1, math.ceil(bucket[0] + window_seconds - now))
                return False, retry_after
            bucket.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


auth_rate_limiter = SlidingWindowRateLimiter()


def enforce_auth_rate_limit(
    request: Request,
    *,
    bucket_prefix: str,
    max_requests: int,
    window_seconds: int,
    limiter: SlidingWindowRateLimiter | None = None,
) -> None:
    if not settings.RATE_LIMIT_ENABLED:
        return
    client_ip = resolve_client_ip(request)
    active_limiter = limiter or auth_rate_limiter
    allowed, retry_after = active_limiter.check(
        f"{bucket_prefix}:{client_ip}",
        max_requests=max_requests,
        window_seconds=window_seconds,
    )
    if not allowed:
        raise RateLimitExceededError(retry_after=retry_after)


def rate_limit_login(request: Request) -> None:
    enforce_auth_rate_limit(
        request,
        bucket_prefix="login",
        max_requests=settings.LOGIN_RATE_LIMIT_MAX_REQUESTS,
        window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
    )


def rate_limit_register(request: Request) -> None:
    enforce_auth_rate_limit(
        request,
        bucket_prefix="register",
        max_requests=settings.REGISTER_RATE_LIMIT_MAX_REQUESTS,
        window_seconds=settings.REGISTER_RATE_LIMIT_WINDOW_SECONDS,
    )
