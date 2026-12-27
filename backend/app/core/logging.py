import contextvars
import json
import logging
import re
import sys
from datetime import datetime, timezone
from uuid import uuid4

request_id_var: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="-")

_VALID_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

_ALLOWED_EXTRA_FIELDS = (
    "event",
    "request_id",
    "method",
    "route",
    "status_code",
    "duration_ms",
    "exception_type",
)


def sanitize_request_id(candidate: str | None, *, trusted: bool) -> str:
    """Accept a bounded, safe request ID from trusted proxies or generate a fresh UUID hex."""
    if trusted and candidate:
        trimmed = candidate.strip()
        if _VALID_REQUEST_ID_RE.match(trimmed):
            return trimmed
    return uuid4().hex


class JsonLogFormatter(logging.Formatter):
    """Structured JSON formatter using an explicit allowlist of safe operational fields."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ"),
            "level": record.levelname,
            "logger": record.name,
            "event": getattr(record, "event", record.getMessage()),
            "request_id": getattr(record, "request_id", request_id_var.get("-")),
        }
        for field in _ALLOWED_EXTRA_FIELDS:
            if field in ("event", "request_id"):
                continue
            val = getattr(record, field, None)
            if val is not None:
                payload[field] = val
        if record.exc_info and record.exc_info[0] is not None:
            payload["exception_type"] = record.exc_info[0].__name__
        return json.dumps(payload, separators=(",", ":"))


def configure_logging(*, debug: bool = False) -> logging.Logger:
    """Configure root/app JSON logging to stdout without leaking SQL parameters."""
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonLogFormatter())

    app_logger = logging.getLogger("softhour")
    app_logger.handlers.clear()
    app_logger.addHandler(handler)
    app_logger.setLevel(logging.DEBUG if debug else logging.INFO)
    app_logger.propagate = False

    if not debug:
        logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)
        logging.getLogger("uvicorn.access").setLevel(logging.WARNING)

    return app_logger
