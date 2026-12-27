import json
import logging

from app.core.logging import JsonLogFormatter, configure_logging, sanitize_request_id


def test_json_log_formatter_allowlist_and_utc_timestamp():
    formatter = JsonLogFormatter()
    record = logging.LogRecord(
        name="softhour",
        level=logging.INFO,
        pathname=__file__,
        lineno=10,
        msg="http_request",
        args=(),
        exc_info=None,
    )
    record.event = "http_request"
    record.request_id = "req-123"
    record.method = "POST"
    record.route = "/api/v1/auth/login"
    record.status_code = 200
    record.duration_ms = 12.5
    # Arbitrary extra fields not on allowlist must never leak
    record.password = "SecretPassword123!"
    record.authorization = "Bearer secret-jwt"

    parsed = json.loads(formatter.format(record))
    assert parsed["timestamp"].endswith("Z")
    assert parsed["level"] == "INFO"
    assert parsed["event"] == "http_request"
    assert parsed["request_id"] == "req-123"
    assert parsed["route"] == "/api/v1/auth/login"
    assert "password" not in parsed
    assert "authorization" not in parsed


def test_sanitize_request_id_trust_and_bounds():
    assert sanitize_request_id("abc-123_XYZ", trusted=True) == "abc-123_XYZ"
    # Untrusted source generates fresh UUID instead of accepting caller header
    generated = sanitize_request_id("caller-supplied-id", trusted=False)
    assert generated != "caller-supplied-id"
    assert len(generated) == 32

    # Oversized or malformed ID from trusted source is rejected
    bad_id = sanitize_request_id("bad id with spaces!", trusted=True)
    assert bad_id != "bad id with spaces!"
    assert len(bad_id) == 32


def test_configure_logging_disables_sql_echo_in_production():
    configure_logging(debug=False)
    assert logging.getLogger("sqlalchemy.engine").level == logging.WARNING


from io import StringIO


def test_request_logs_emit_json_without_query_or_auth_secrets(client):
    buf = StringIO()
    handler = logging.StreamHandler(buf)
    handler.setFormatter(JsonLogFormatter())
    softhour_logger = logging.getLogger("softhour")
    softhour_logger.addHandler(handler)
    try:
        resp = client.get(
            "/api/v1/health?secret_query=do_not_log",
            headers={"Authorization": "Bearer super-secret-token"},
        )
    finally:
        softhour_logger.removeHandler(handler)

    assert resp.status_code == 200
    assert "X-Request-ID" in resp.headers
    out_lines = [line for line in buf.getvalue().splitlines() if line.strip().startswith("{")]
    assert len(out_lines) >= 1
    formatted = out_lines[-1]
    assert "do_not_log" not in formatted
    assert "super-secret-token" not in formatted
    parsed = json.loads(formatted)
    assert parsed["route"] == "/api/v1/health"
    assert parsed["status_code"] == 200
