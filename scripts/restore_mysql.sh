#!/usr/bin/env bash
set -euo pipefail
umask 077

# Softhour Planner — Safe MySQL 8.0 Restore Script
# Refuses to target PRODUCTION_DB_NAME unless --allow-production-restore AND --confirm-production are passed.

TARGET_DB=""
BACKUP_FILE=""
ALLOW_PROD=0
CONFIRM_PROD=""
MYSQL_HOST="${MYSQL_HOST:-127.0.0.1}"
MYSQL_PORT="${MYSQL_PORT:-3306}"
MYSQL_USER="${MYSQL_USER:-}"
MYSQL_PASSWORD="${MYSQL_PASSWORD:-}"
PRODUCTION_DB_NAME="${PRODUCTION_DB_NAME:-softhour_planner}"
MYSQL_BIN="${MYSQL_BIN:-mysql}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target-db)
      TARGET_DB="${2:-}"
      shift 2
      ;;
    --backup)
      BACKUP_FILE="${2:-}"
      shift 2
      ;;
    --allow-production-restore)
      ALLOW_PROD=1
      shift
      ;;
    --confirm-production)
      CONFIRM_PROD="${2:-}"
      shift 2
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 2
      ;;
  esac
done

if [[ -z "$TARGET_DB" || -z "$BACKUP_FILE" ]]; then
  echo "Usage: $0 --target-db <db_name> --backup <backup_file>" >&2
  exit 2
fi

if [[ "$TARGET_DB" == "$PRODUCTION_DB_NAME" ]]; then
  if [[ "$ALLOW_PROD" -ne 1 || "$CONFIRM_PROD" != "$PRODUCTION_DB_NAME" ]]; then
    echo "REFUSED: Target database '$TARGET_DB' matches PRODUCTION_DB_NAME. Pass --allow-production-restore --confirm-production $PRODUCTION_DB_NAME to proceed." >&2
    exit 3
  fi
fi

if [[ -z "$MYSQL_USER" || -z "$MYSQL_PASSWORD" ]]; then
  echo "ERROR: MYSQL_USER and MYSQL_PASSWORD must be set in environment." >&2
  exit 1
fi

if [[ ! -f "$BACKUP_FILE" || -L "$BACKUP_FILE" ]]; then
  echo "ERROR: Backup file does not exist or is an unsafe symlink: $BACKUP_FILE" >&2
  exit 1
fi

if [[ ! -f "${BACKUP_FILE}.sha256" ]]; then
  echo "ERROR: Missing checksum file: ${BACKUP_FILE}.sha256" >&2
  exit 1
fi

EXPECTED_SHA="$(awk '{print $1}' "${BACKUP_FILE}.sha256")"
ACTUAL_SHA="$(sha256sum "$BACKUP_FILE" | awk '{print $1}')"
if [[ "$EXPECTED_SHA" != "$ACTUAL_SHA" ]]; then
  echo "ERROR: Checksum mismatch for $BACKUP_FILE" >&2
  exit 1
fi

TMP_CNF=""
TMP_DEC=""
cleanup() {
  local rc=$?
  [[ -n "$TMP_CNF" && -f "$TMP_CNF" ]] && rm -f "$TMP_CNF"
  [[ -n "$TMP_DEC" && -f "$TMP_DEC" ]] && rm -f "$TMP_DEC"
  exit $rc
}
trap cleanup EXIT

ARCHIVE_GZ="$BACKUP_FILE"
if [[ "$BACKUP_FILE" == *.gpg ]]; then
  TMP_DEC="$(mktemp)"
  gpg --batch --yes --decrypt --output "$TMP_DEC" "$BACKUP_FILE"
  ARCHIVE_GZ="$TMP_DEC"
elif [[ "$BACKUP_FILE" == *.age ]]; then
  if [[ -z "${BACKUP_AGE_IDENTITY:-}" ]]; then
    echo "ERROR: BACKUP_AGE_IDENTITY is required to decrypt .age backups." >&2
    exit 1
  fi
  TMP_DEC="$(mktemp)"
  age --decrypt -i "$BACKUP_AGE_IDENTITY" -o "$TMP_DEC" "$BACKUP_FILE"
  ARCHIVE_GZ="$TMP_DEC"
fi

gzip -t "$ARCHIVE_GZ"

TMP_CNF="$(mktemp)"
chmod 600 "$TMP_CNF"
cat > "$TMP_CNF" <<EOF
[client]
host=${MYSQL_HOST}
port=${MYSQL_PORT}
user=${MYSQL_USER}
password=${MYSQL_PASSWORD}
EOF

echo "Restoring backup '$BACKUP_FILE' into target database '$TARGET_DB'..."
"$MYSQL_BIN" --defaults-extra-file="$TMP_CNF" -e "CREATE DATABASE IF NOT EXISTS \`${TARGET_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
gzip -dc "$ARCHIVE_GZ" | sed "s/\`${PRODUCTION_DB_NAME}\`/\`${TARGET_DB}\`/g" | "$MYSQL_BIN" --defaults-extra-file="$TMP_CNF" "$TARGET_DB"
echo "RESTORE_OK target_db=${TARGET_DB}"
