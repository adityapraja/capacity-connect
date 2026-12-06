#!/usr/bin/env bash
set -euo pipefail

# MongoDB restore script (supports .archive.gz and AES-256 .archive.gz.enc)
# Usage: ./scripts/restore-mongo.sh <backup_file>

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <backup_file>" >&2
  exit 1
fi

BACKUP_FILE="$1"
MONGO_URI="${MONGO_URI:-mongodb://localhost:27017/capacity_connect}"
DOCKER_CONTAINER="${MONGO_CONTAINER:-}"
DROP_BEFORE_RESTORE="${DROP_BEFORE_RESTORE:-true}"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "Error: backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

if [ -f "$BACKUP_FILE.sha256" ] && command -v sha256sum >/dev/null 2>&1; then
  echo "Verifying checksum..."
  sha256sum -c "$BACKUP_FILE.sha256"
fi

RESTORE_ARGS=(--uri="$MONGO_URI" --archive --gzip)
if [ "$DROP_BEFORE_RESTORE" = "true" ]; then
  RESTORE_ARGS+=(--drop)
fi

run_mongorestore() {
  if [ -n "$DOCKER_CONTAINER" ]; then
    docker exec -i "$DOCKER_CONTAINER" mongorestore "${RESTORE_ARGS[@]}"
  elif command -v mongorestore >/dev/null 2>&1; then
    mongorestore "${RESTORE_ARGS[@]}"
  else
    echo "Error: mongorestore not found locally and MONGO_CONTAINER not set." >&2
    exit 1
  fi
}

case "$BACKUP_FILE" in
  *.enc)
    if [ -z "${BACKUP_ENCRYPTION_KEY:-}" ]; then
      echo "Error: BACKUP_ENCRYPTION_KEY must be set to decrypt $BACKUP_FILE" >&2
      exit 1
    fi
    openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "$BACKUP_FILE" | run_mongorestore
    ;;
  *.archive.gz)
    run_mongorestore < "$BACKUP_FILE"
    ;;
  *)
    echo "Error: unsupported backup extension for $BACKUP_FILE (expected .archive.gz or .archive.gz.enc)" >&2
    exit 1
    ;;
esac

echo "Restore complete from $BACKUP_FILE"
