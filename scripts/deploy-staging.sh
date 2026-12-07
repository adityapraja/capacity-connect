#!/usr/bin/env bash
set -euo pipefail

# Staging deploy + automated health verification + rollback script for Capacity Connect
# Usage:
#   ./scripts/deploy-staging.sh              # Build, snapshot :rollback tags, deploy, verify health
#   ./scripts/deploy-staging.sh --rollback   # Restore :rollback image tags and restart api & web
#   ./scripts/deploy-staging.sh --dry-run    # Validate compose config & print deploy/rollback steps

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.staging.yml}"
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-capacity-connect-staging}"
API_HEALTH_URL="${API_HEALTH_URL:-http://localhost:8080/health}"
HEALTH_RETRIES="${HEALTH_RETRIES:-15}"
HEALTH_INTERVAL="${HEALTH_INTERVAL:-4}"
ROLLBACK_MODE=false
DRY_RUN=false

for arg in "$@"; do
  case "$arg" in
    --rollback)
      ROLLBACK_MODE=true
      ;;
    --dry-run)
      DRY_RUN=true
      ;;
    -h|--help)
      echo "Usage: $0 [--rollback | --dry-run]"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

compose() {
  docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" "$@"
}

if ! command -v docker >/dev/null 2>&1; then
  echo "Error: docker CLI is required." >&2
  exit 1
fi

echo "[staging] Validating $COMPOSE_FILE..."
compose config --quiet

if [ "$DRY_RUN" = true ]; then
  if [ "$ROLLBACK_MODE" = true ]; then
    echo "[dry-run] Would restore ${PROJECT_NAME}-api:rollback and ${PROJECT_NAME}-web:rollback images and restart services."
  else
    echo "[dry-run] Would tag existing images as :rollback, build & start $COMPOSE_FILE, and probe $API_HEALTH_URL."
  fi
  exit 0
fi

wait_for_health() {
  local attempt=1
  while [ "$attempt" -le "$HEALTH_RETRIES" ]; do
    if curl -fsS "$API_HEALTH_URL" >/dev/null 2>&1; then
      echo "[staging] Health check passed ($API_HEALTH_URL)."
      return 0
    fi
    echo "[staging] Waiting for $API_HEALTH_URL ($attempt/$HEALTH_RETRIES)..."
    sleep "$HEALTH_INTERVAL"
    attempt=$((attempt + 1))
  done
  echo "[staging] Health check failed after $HEALTH_RETRIES attempts." >&2
  return 1
}

perform_rollback() {
  echo "[staging] Rolling back api and web to :rollback tags..."
  for svc in api web; do
    local current_img="${PROJECT_NAME}-${svc}:latest"
    local rollback_img="${PROJECT_NAME}-${svc}:rollback"
    if ! docker image inspect "$rollback_img" >/dev/null 2>&1; then
      echo "Error: rollback image $rollback_img not found." >&2
      exit 1
    fi
    docker tag "$rollback_img" "$current_img"
  done
  compose up -d --no-build api web
  wait_for_health
  echo "[staging] Rollback completed cleanly."
}

if [ "$ROLLBACK_MODE" = true ]; then
  perform_rollback
  exit 0
fi

echo "[staging] Snapshotting current api & web images to :rollback (if present)..."
for svc in api web; do
  local_img="${PROJECT_NAME}-${svc}:latest"
  if docker image inspect "$local_img" >/dev/null 2>&1; then
    docker tag "$local_img" "${PROJECT_NAME}-${svc}:rollback"
  fi
done

echo "[staging] Building and starting staging stack..."
compose up -d --build --wait

if ! wait_for_health; then
  echo "[staging] Deploy health verification failed; triggering automatic rollback..." >&2
  perform_rollback
  exit 1
fi

echo "[staging] Deploy completed and verified."
