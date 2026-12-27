#!/usr/bin/env bash
set -euo pipefail
umask 077

# Softhour Planner — MySQL 8.0 Backup, Encryption, Off-Host Verification & Retention
# Usage:
#   MYSQL_HOST=db MYSQL_DATABASE=softhour_planner MYSQL_USER=softhour_app MYSQL_PASSWORD=... \
#     ./scripts/backup_mysql.sh [--tier daily|weekly|monthly] [--dry-run-retention]

TIER="daily"
DRY_RUN_RETENTION=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --tier)
      TIER="${2:-}"
      shift 2
      ;;
    --dry-run-retention)
      DRY_RUN_RETENTION=1
      shift
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 2
      ;;
  esac
done

case "$TIER" in
  daily|weekly|monthly) ;;
  *)
    echo "Invalid --tier '$TIER' (must be daily, weekly, or monthly)." >&2
    exit 2
    ;;
esac

MYSQL_HOST="${MYSQL_HOST:-127.0.0.1}"
MYSQL_PORT="${MYSQL_PORT:-3306}"
MYSQL_DATABASE="${MYSQL_DATABASE:-softhour_planner}"
MYSQL_USER="${MYSQL_USER:-}"
MYSQL_PASSWORD="${MYSQL_PASSWORD:-}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_ENCRYPT_MODE="${BACKUP_ENCRYPT_MODE:-none}"   # none | gpg | age
BACKUP_GPG_RECIPIENT="${BACKUP_GPG_RECIPIENT:-}"
BACKUP_AGE_RECIPIENT="${BACKUP_AGE_RECIPIENT:-}"
BACKUP_REMOTE_DEST="${BACKUP_REMOTE_DEST:-}"       # Optional local staging dir or s3:// or user@host:/path
BACKUP_ALERT_HOOK="${BACKUP_ALERT_HOOK:-}"         # Optional executable/command invoked on status
RETENTION_DAILY="${RETENTION_DAILY:-7}"
RETENTION_WEEKLY="${RETENTION_WEEKLY:-4}"
RETENTION_MONTHLY="${RETENTION_MONTHLY:-3}"
MYSQLDUMP_BIN="${MYSQLDUMP_BIN:-mysqldump}"

if [[ -z "$MYSQL_USER" || -z "$MYSQL_PASSWORD" ]]; then
  echo "ERROR: MYSQL_USER and MYSQL_PASSWORD must be set in environment." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR/$TIER"
BACKUP_DIR_ABS="$(cd "$BACKUP_DIR" && pwd -P)"
TIER_DIR="$BACKUP_DIR_ABS/$TIER"

if [[ -L "$BACKUP_DIR" || -L "$TIER_DIR" ]]; then
  echo "ERROR: Unsafe symlink detected in backup directory path." >&2
  exit 1
fi

TMP_CNF=""
TMP_ARTIFACT=""
notify_hook() {
  local status_label="$1"
  local msg="$2"
  if [[ -n "$BACKUP_ALERT_HOOK" ]]; then
    BACKUP_STATUS="$status_label" BACKUP_MESSAGE="$msg" bash -c "$BACKUP_ALERT_HOOK" || true
  fi
}

cleanup() {
  local rc=$?
  if [[ -n "$TMP_CNF" && -f "$TMP_CNF" ]]; then
    rm -f "$TMP_CNF"
  fi
  if [[ -n "$TMP_ARTIFACT" && -f "$TMP_ARTIFACT" ]]; then
    rm -f "$TMP_ARTIFACT"
  fi
  if [[ $rc -ne 0 ]]; then
    notify_hook "FAILED" "Backup failed with exit code $rc"
  fi
  exit $rc
}
trap cleanup EXIT

TMP_CNF="$(mktemp)"
chmod 600 "$TMP_CNF"
cat > "$TMP_CNF" <<EOF
[client]
host=${MYSQL_HOST}
port=${MYSQL_PORT}
user=${MYSQL_USER}
password=${MYSQL_PASSWORD}
EOF

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE_NAME="softhour_${MYSQL_DATABASE}_${TIER}_${STAMP}_$$"
TMP_GZ="$(mktemp "${TIER_DIR}/${BASE_NAME}.sql.gz.XXXXXX")"
TMP_ARTIFACT="$TMP_GZ"

"$MYSQLDUMP_BIN" \
  --defaults-extra-file="$TMP_CNF" \
  --single-transaction \
  --routines \
  --triggers \
  --databases "$MYSQL_DATABASE" | gzip -c > "$TMP_GZ"

if [[ ! -s "$TMP_GZ" ]]; then
  echo "ERROR: Produced dump archive is empty." >&2
  exit 1
fi

gzip -t "$TMP_GZ"

FINAL_NAME="${BASE_NAME}.sql.gz"
FINAL_TMP="$TMP_GZ"

if [[ "$BACKUP_ENCRYPT_MODE" == "gpg" ]]; then
  if [[ -z "$BACKUP_GPG_RECIPIENT" ]]; then
    echo "ERROR: BACKUP_GPG_RECIPIENT is required when BACKUP_ENCRYPT_MODE=gpg." >&2
    exit 1
  fi
  TMP_ENC="${TMP_GZ}.gpg"
  gpg --batch --yes --trust-model always --recipient "$BACKUP_GPG_RECIPIENT" --output "$TMP_ENC" --encrypt "$TMP_GZ"
  rm -f "$TMP_GZ"
  TMP_ARTIFACT="$TMP_ENC"
  FINAL_TMP="$TMP_ENC"
  FINAL_NAME="${FINAL_NAME}.gpg"
elif [[ "$BACKUP_ENCRYPT_MODE" == "age" ]]; then
  if [[ -z "$BACKUP_AGE_RECIPIENT" ]]; then
    echo "ERROR: BACKUP_AGE_RECIPIENT is required when BACKUP_ENCRYPT_MODE=age." >&2
    exit 1
  fi
  TMP_ENC="${TMP_GZ}.age"
  age -r "$BACKUP_AGE_RECIPIENT" -o "$TMP_ENC" "$TMP_GZ"
  rm -f "$TMP_GZ"
  TMP_ARTIFACT="$TMP_ENC"
  FINAL_TMP="$TMP_ENC"
  FINAL_NAME="${FINAL_NAME}.age"
elif [[ "$BACKUP_ENCRYPT_MODE" != "none" ]]; then
  echo "ERROR: Unsupported BACKUP_ENCRYPT_MODE '$BACKUP_ENCRYPT_MODE'." >&2
  exit 1
fi

FINAL_PATH="${TIER_DIR}/${FINAL_NAME}"
if [[ -e "$FINAL_PATH" ]]; then
  echo "ERROR: Target backup file already exists: $FINAL_PATH" >&2
  exit 1
fi

mv "$FINAL_TMP" "$FINAL_PATH"
TMP_ARTIFACT=""
chmod 600 "$FINAL_PATH"

sha256sum "$FINAL_PATH" > "${FINAL_PATH}.sha256"
chmod 600 "${FINAL_PATH}.sha256"
EXPECTED_SHA="$(awk '{print $1}' "${FINAL_PATH}.sha256")"

# Optional off-host upload + checksum verification
if [[ -n "$BACKUP_REMOTE_DEST" ]]; then
  if [[ -d "$BACKUP_REMOTE_DEST" ]]; then
    cp "$FINAL_PATH" "${BACKUP_REMOTE_DEST}/${FINAL_NAME}"
    cp "${FINAL_PATH}.sha256" "${BACKUP_REMOTE_DEST}/${FINAL_NAME}.sha256"
    REMOTE_SHA="$(sha256sum "${BACKUP_REMOTE_DEST}/${FINAL_NAME}" | awk '{print $1}')"
    if [[ "$REMOTE_SHA" != "$EXPECTED_SHA" || ! -f "${BACKUP_REMOTE_DEST}/${FINAL_NAME}" ]]; then
      echo "ERROR: Off-host backup checksum verification failed." >&2
      exit 1
    fi
  elif [[ "$BACKUP_REMOTE_DEST" == s3://* ]]; then
    aws s3 cp "$FINAL_PATH" "${BACKUP_REMOTE_DEST%/}/${FINAL_NAME}"
    aws s3 cp "${FINAL_PATH}.sha256" "${BACKUP_REMOTE_DEST%/}/${FINAL_NAME}.sha256"
    aws s3api head-object --bucket "${BACKUP_REMOTE_DEST#s3://}" --key "${FINAL_NAME}" >/dev/null
  else
    rsync -az "$FINAL_PATH" "${FINAL_PATH}.sha256" "$BACKUP_REMOTE_DEST"
    if [[ "$BACKUP_REMOTE_DEST" == *:* && "${BACKUP_RSYNC_VERIFY_SSH:-1}" == "1" ]]; then
      REMOTE_HOST_PART="${BACKUP_REMOTE_DEST%%:*}"
      REMOTE_PATH_PART="${BACKUP_REMOTE_DEST#*:}"
      REMOTE_SHA="$(ssh "$REMOTE_HOST_PART" "sha256sum '${REMOTE_PATH_PART%/}/${FINAL_NAME}'" | awk '{print $1}')"
      if [[ "$REMOTE_SHA" != "$EXPECTED_SHA" ]]; then
        echo "ERROR: Remote rsync checksum verification failed." >&2
        exit 1
      fi
    fi
  fi
fi

# Retention pruning (only after validated backup succeeds; never deletes the only known-good backup)
prune_tier() {
  local dir="$1"
  local keep="$2"
  mapfile -t files < <(find "$dir" -maxdepth 1 -type f \( -name "softhour_*.sql.gz" -o -name "softhour_*.sql.gz.gpg" -o -name "softhour_*.sql.gz.age" \) | sort -r)
  local total="${#files[@]}"
  if [[ "$total" -le 1 || "$total" -le "$keep" ]]; then
    return 0
  fi
  for ((i=keep; i<total; i++)); do
    local candidate="${files[$i]}"
    if [[ -L "$candidate" || "$candidate" != "${BACKUP_DIR_ABS}/"* ]]; then
      echo "ERROR: Refusing unsafe retention deletion target: $candidate" >&2
      exit 1
    fi
    if [[ "$DRY_RUN_RETENTION" -eq 1 ]]; then
      echo "DRY-RUN PRUNE: $candidate"
    else
      rm -f "$candidate" "${candidate}.sha256"
      echo "PRUNED: $candidate"
    fi
  done
}

case "$TIER" in
  daily) prune_tier "$TIER_DIR" "$RETENTION_DAILY" ;;
  weekly) prune_tier "$TIER_DIR" "$RETENTION_WEEKLY" ;;
  monthly) prune_tier "$TIER_DIR" "$RETENTION_MONTHLY" ;;
esac

notify_hook "SUCCESS" "Validated backup created: ${FINAL_NAME}"
echo "BACKUP_OK ${FINAL_PATH} sha256=${EXPECTED_SHA}"
