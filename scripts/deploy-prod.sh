#!/usr/bin/env bash
set -euo pipefail

# Production deploy + pre-deploy backup + migration + observability verification + rollback script
# Usage:
#   ./scripts/deploy-prod.sh              # Backup, snapshot :rollback, deploy, migrate, verify /ready
#   ./scripts/deploy-prod.sh --rollback   # Restore :rollback images & restart api/worker/web
#   ./scripts/deploy-prod.sh --dry-run    # Validate prod compose config & print deploy/rollback steps

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env.production}"
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-capacity-connect-prod}"
TLS_CERT_DIR="${TLS_CERT_DIR:-./certs}"
API_READY_URL="${API_READY_URL:-https://127.0.0.1/ready}"
HEALTH_RETRIES="${HEALTH_RETRIES:-20}"
HEALTH_INTERVAL="${HEALTH_INTERVAL:-5}"
ROLLBACK_MODE=false
DRY_RUN=false
SKIP_BACKUP=false

for arg in "$@"; do
  case "$arg" in
    --rollback) ROLLBACK_MODE=true ;;
    --dry-run) DRY_RUN=true ;;
    --skip-backup) SKIP_BACKUP=true ;;
    -h|--help)
      echo "Usage: $0 [--rollback | --dry-run | --skip-backup]"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

if ! command -v docker >/dev/null 2>&1; then
  echo "Error: docker CLI is required." >&2
  exit 1
fi

compose() {
  if [ -f "$ENV_FILE" ]; then
    docker compose -p "$PROJECT_NAME" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
  else
    docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" "$@"
  fi
}

echo "[prod] Validating $COMPOSE_FILE..."
compose config --quiet

if [ "$DRY_RUN" = true ]; then
  if [ "$ROLLBACK_MODE" = true ]; then
    echo "[dry-run] Would restore ${PROJECT_NAME}-api:rollback and ${PROJECT_NAME}-web:rollback images and verify $API_READY_URL."
  else
    echo "[dry-run] Would verify $ENV_FILE + TLS certs in $TLS_CERT_DIR, run backup-mongo.sh, snapshot :rollback tags, deploy $COMPOSE_FILE, run migrate:up + verify:observability, and verify $API_READY_URL."
  fi
  exit 0
fi

if [ ! -f "$ENV_FILE" ]; then
  echo "Error: $ENV_FILE not found. Copy .env.production.example to $ENV_FILE and configure real secrets." >&2
  exit 1
fi

if grep -qE "replace-with-|ReplaceWithStrong" "$ENV_FILE"; then
  echo "Error: $ENV_FILE still contains placeholder secrets (replace-with-*)." >&2
  exit 1
fi

if [ ! -f "${TLS_CERT_DIR}/fullchain.pem" ] || [ ! -f "${TLS_CERT_DIR}/privkey.pem" ]; then
  echo "Error: TLS certificates missing in ${TLS_CERT_DIR} (expected fullchain.pem and privkey.pem)." >&2
  exit 1
fi

wait_for_ready() {
  local attempt=1
  while [ "$attempt" -le "$HEALTH_RETRIES" ]; do
    if curl -fsSk "$API_READY_URL" >/dev/null 2>&1 || docker exec cc-prod-api node -e "fetch('http://127.0.0.1:5000/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
      echo "[prod] Readiness probe passed."
      return 0
    fi
    echo "[prod] Waiting for API readiness ($attempt/$HEALTH_RETRIES)..."
    sleep "$HEALTH_INTERVAL"
    attempt=$((attempt + 1))
  done
  echo "[prod] Readiness probe failed after $HEALTH_RETRIES attempts." >&2
  return 1
}

perform_rollback() {
  echo "[prod] Rolling back api and web to :rollback tags..."
  for svc in api web; do
    local current_img="${PROJECT_NAME}-${svc}:latest"
    local rollback_img="${PROJECT_NAME}-${svc}:rollback"
    if ! docker image inspect "$rollback_img" >/dev/null 2>&1; then
      echo "Error: rollback image $rollback_img not found." >&2
      exit 1
    fi
    docker tag "$rollback_img" "$current_img"
  done
  compose up -d --no-build api worker web
  wait_for_ready
  echo "[prod] Rollback completed cleanly. If schema rollback is required, run: docker compose -f $COMPOSE_FILE exec api npm run migrate:down"
}

if [ "$ROLLBACK_MODE" = true ]; then
  perform_rollback
  exit 0
fi

if [ "$SKIP_BACKUP" = false ] && docker ps --format '{{.Names}}' | grep -q '^cc-prod-mongo$'; then
  echo "[prod] Taking pre-deploy MongoDB backup..."
  MONGO_CONTAINER=cc-prod-mongo ./scripts/backup-mongo.sh ./backups/prod
fi

echo "[prod] Snapshotting current api & web images as :rollback (if present)..."
for svc in api web; do
  local_img="${PROJECT_NAME}-${svc}:latest"
  if docker image inspect "$local_img" >/dev/null 2>&1; then
    docker tag "$local_img" "${PROJECT_NAME}-${svc}:rollback"
  fi
done

echo "[prod] Building and starting production stack..."
compose up -d --build --wait

echo "[prod] Applying database migrations and baseline seed..."
compose exec -T api npm run migrate:up
compose exec -T api npm run seed

if ! wait_for_ready; then
  echo "[prod] Post-deploy readiness check failed; initiating automatic rollback..." >&2
  perform_rollback
  exit 1
fi

compose exec -T api npm run verify:observability
echo "[prod] Production deploy completed and verified."
