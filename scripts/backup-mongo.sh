#!/usr/bin/env bash
set -euo pipefail

# Encrypted/compressed MongoDB backup script for Capacity Connect staging/prod
# Usage: ./scripts/backup-mongo.sh [output_dir]

BACKUP_DIR="${1:-./backups}"
MONGO_URI="${MONGO_URI:-mongodb://localhost:27017/capacity_connect}"
DOCKER_CONTAINER="${MONGO_CONTAINER:-}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$BACKUP_DIR"

ARCHIVE_PATH="$BACKUP_DIR/capacity-connect-$TIMESTAMP.archive.gz"

run_mongodump() {
  if [ -n "$DOCKER_CONTAINER" ]; then
    docker exec "$DOCKER_CONTAINER" mongodump --uri="$MONGO_URI" --archive --gzip
  elif command -v mongodump >/dev/null 2>&1; then
    mongodump --uri="$MONGO_URI" --archive --gzip
  else
    echo "Error: mongodump not found locally and MONGO_CONTAINER not set." >&2
    exit 1
  fi
}

if [ -n "${BACKUP_ENCRYPTION_KEY:-}" ]; then
  OUT_FILE="$ARCHIVE_PATH.enc"
  run_mongodump | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_ENCRYPTION_KEY -out "$OUT_FILE"
  echo "Created encrypted backup: $OUT_FILE"
else
  OUT_FILE="$ARCHIVE_PATH"
  run_mongodump > "$OUT_FILE"
  echo "Created compressed backup: $OUT_FILE"
fi

# Generate SHA-256 checksum for integrity verification
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$OUT_FILE" > "$OUT_FILE.sha256"
fi

# Prune backups older than retention window
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name "capacity-connect-*.archive.gz*" \) -mtime +"$RETENTION_DAYS" -delete

echo "Backup complete. Retention: ${RETENTION_DAYS} days."
