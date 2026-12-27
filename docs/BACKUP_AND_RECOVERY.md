# Softhour Planner — Backup, Recovery & Production Security Operations

---

## 1. Authentication Rate Limiting & Trusted Proxies

- **Endpoints protected:** `POST /api/v1/auth/login` (`10` req/min/IP) and `POST /api/v1/auth/register` (`5` req/min/IP), configurable via `RATE_LIMIT_ENABLED`, `LOGIN_RATE_LIMIT_MAX_REQUESTS`, `LOGIN_RATE_LIMIT_WINDOW_SECONDS`, `REGISTER_RATE_LIMIT_MAX_REQUESTS`, and `REGISTER_RATE_LIMIT_WINDOW_SECONDS`.
- **Response on limit exceeded:** HTTP `429` with `{"error": {"code": "RATE_LIMITED", ...}}` and `Retry-After` header.
- **Trusted Proxy IP Resolution (`TRUSTED_PROXY_IPS`):** `X-Forwarded-For` is trusted **only** when the direct peer IP belongs to `TRUSTED_PROXY_IPS` (defaults safely to `127.0.0.1`; do **not** trust broad `172.16.0.0/12` or `10.0.0.0/8` CIDRs). After deployment, inspect the live `proxy` container IP or `softhour_internal` subnet and pin `TRUSTED_PROXY_IPS` to that exact address. Untrusted clients cannot spoof `X-Forwarded-For`.
- **Multi-Worker Limitation:** The built-in sliding-window limiter is process-local in-memory, which is thread-safe for the recommended `UVICORN_WORKERS=1` single-VPS deployment. If scaled to multiple workers or replicas, add edge/reverse-proxy rate limiting or a shared store.

---

## 2. Structured JSON Logging & Redaction

- Configured in `backend/app/core/logging.py` (`JsonLogFormatter` → `stdout`).
- **Explicit Allowlist:** Only `timestamp` (UTC), `level`, `logger`, `event`, `request_id`, `method`, `route` (route template without query strings), `status_code`, `duration_ms`, and `exception_type` are emitted.
- **Redaction:** Passwords, JWTs, refresh cookies, CSRF tokens, `Authorization` headers, request/response bodies, SQL parameters (`sqlalchemy.engine` set to `WARNING` when `DEBUG=false`), mood/sleep/budget/reading content, and export payloads are never logged.
- **Docker Log Rotation:** `docker-compose.yml` configures `json-file` with `max-size: "10m"` and `max-file: "3"`.

---

## 3. MySQL Backup Script (`scripts/backup_mysql.sh`)

```bash
MYSQL_HOST=db MYSQL_DATABASE=softhour_planner MYSQL_USER=softhour_app MYSQL_PASSWORD='<SECRET>' \
  BACKUP_DIR=/var/backups/softhour BACKUP_ENCRYPT_MODE=age BACKUP_AGE_RECIPIENT='age1...' \
  BACKUP_REMOTE_DEST='<OFF_HOST_DEST>' ./scripts/backup_mysql.sh --tier daily
```

- Uses `--defaults-extra-file` (`mktemp`, `chmod 600`, cleaned on `EXIT`) — never passes passwords on the CLI.
- Uses `set -euo pipefail`, `--single-transaction --routines --triggers --databases`, `gzip -t` validation, atomic `.tmp` → final rename, and SHA-256 checksums (`.sha256`).
- **Encryption:** Production runbooks require `BACKUP_ENCRYPT_MODE=age` or `gpg` before off-host transfer. Store decryption keys off-host in a secure password/secret vault; losing the key renders encrypted backups unrecoverable.
- **Retention Defaults:** `7` daily (`RETENTION_DAILY=7`), `4` weekly (`RETENTION_WEEKLY=4`), `3` monthly (`RETENTION_MONTHLY=3`). Pruning runs only after validation succeeds, supports `--dry-run-retention`, and never deletes the only known-good backup.
- **Off-Host Verification:** Verifies destination file existence and SHA-256 checksum match (`BACKUP_REMOTE_DEST` supports local staging, `s3://`, or `rsync`).

---

## 4. Safe Restore & Disposable Testing (`scripts/restore_mysql.sh`)

- **Disposable Restore Test (`softhour_restore_test`):**
  ```bash
  MYSQL_HOST=db MYSQL_USER=root MYSQL_PASSWORD='<SECRET>' \
    ./scripts/restore_mysql.sh --target-db softhour_restore_test --backup /var/backups/softhour/daily/<FILE>.sql.gz
  ```
- **Production Guard:** Targeting `PRODUCTION_DB_NAME` (`softhour_planner`) is **refused** unless both `--allow-production-restore` and `--confirm-production softhour_planner` are explicitly provided.
- **Post-Restore Verification Checklist:** Verify `alembic current` matches `696a1e9a23b6`, confirm core tables exist, check row counts and foreign-key integrity.

---

## 5. Scheduling & Alert Hooks

Example Linux `crontab` (configure on host after verifying backups):
- Daily backup: `0 2 * * * ... /opt/softhour/scripts/backup_mysql.sh --tier daily`
- Weekly backup: `0 3 * * 0 ... /opt/softhour/scripts/backup_mysql.sh --tier weekly`
- Monthly backup + restore drill: `0 4 1 * * ... /opt/softhour/scripts/backup_mysql.sh --tier monthly`

Set `BACKUP_ALERT_HOOK` to an operator script/webhook command to receive `BACKUP_STATUS` (`SUCCESS` / `FAILED`) and `BACKUP_MESSAGE` notifications. No alert delivery is active unless configured.
