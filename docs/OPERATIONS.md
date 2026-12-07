# Operations, Security & Staging Backup Guide

## 1. Security Baseline

- **API HTTP Security Headers ([app.js](file:///home/adityapraja/code/repos/capacity-connect/server/src/app.js)):**
  - Helmet configured with strict `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `Strict-Transport-Security` (1 year, `includeSubDomains`), and `Referrer-Policy: strict-origin-when-cross-origin`.
  - Express `mongoSanitize()` strips `$` / `.` operators from user input; JSON bodies capped at `1mb`.
  - API rate limiter enforces 300 req / 15 min per client IP (`trust proxy: 1`).
- **Nginx Reverse Proxy Headers ([nginx.conf](file:///home/adityapraja/code/repos/capacity-connect/client/nginx.conf)):**
  - `server_tokens off`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy`, and Content Security Policy (`default-src 'self'`).
- **Automated Supply Chain & CI Performance ([ci.yml](file:///home/adityapraja/code/repos/capacity-connect/.github/workflows/ci.yml)):**
  - `npm audit --omit=dev --audit-level=critical` runs on every PR/push in the `lint` job.
  - `actions/setup-node@v4` caches npm dependencies, `actions/cache@v4` caches Jest transforms, and `docker/build-push-action@v6` uses GitHub Actions layer caching (`cache-from: type=gha`, `cache-to: type=gha,mode=max`).
  - `docker` job validates both `docker-compose.yml` and `docker-compose.staging.yml`, builds the production server image, and scans it via Trivy (`HIGH`/`CRITICAL`).

## 2. Automated Database Backups & Restore Drill

### Creating a Backup

Local or Docker staging backup (`mongodump --archive --gzip`, optionally AES-256-CBC encrypted when `BACKUP_ENCRYPTION_KEY` is provided):

```bash
# Encrypted backup from staging Docker container
MONGO_CONTAINER=cc-staging-mongo \
MONGO_URI="mongodb://localhost:27017/capacity_connect_staging?replicaSet=rs0" \
BACKUP_ENCRYPTION_KEY="<strong-passphrase>" \
./scripts/backup-mongo.sh ./backups
```

### Restoring & Verifying a Backup

```bash
# Verify SHA-256 checksum, decrypt, and restore cleanly
MONGO_CONTAINER=cc-staging-mongo \
MONGO_URI="mongodb://localhost:27017/capacity_connect_staging?replicaSet=rs0" \
BACKUP_ENCRYPTION_KEY="<strong-passphrase>" \
./scripts/restore-mongo.sh ./backups/capacity-connect-YYYYMMDDTHHMMSSZ.archive.gz.enc
```

### Recommended Staging Drill Checklist

1. Schedule daily cron (`0 2 * * *`) on staging host executing `scripts/backup-mongo.sh` into off-instance object storage.
2. Run monthly restore drill against an isolated Mongo database (`capacity_connect_restore_check`) and verify record counts (`users`, `courses`, `enrollments`, `feedback`, `audit_logs`).
3. Rotate `BACKUP_ENCRYPTION_KEY`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET` quarterly.

## 3. Staging Deploy & Rollback Rehearsal

Use [deploy-staging.sh](file:///home/adityapraja/code/repos/capacity-connect/scripts/deploy-staging.sh) with [docker-compose.staging.yml](file:///home/adityapraja/code/repos/capacity-connect/docker-compose.staging.yml) for repeatable staging deploys and instant image rollback:

```bash
# 1. Dry-run rehearsal (validates compose config without mutating containers)
./scripts/deploy-staging.sh --dry-run
./scripts/deploy-staging.sh --rollback --dry-run

# 2. Deploy staging (snapshots existing api/web images as :rollback, builds, waits for /health)
./scripts/deploy-staging.sh

# 3. Manual or post-deploy rollback rehearsal (restores :rollback tags and verifies /health)
./scripts/deploy-staging.sh --rollback
```

### Rollback Rehearsal Steps

1. Take an encrypted pre-deploy MongoDB snapshot via `./scripts/backup-mongo.sh ./backups`.
2. Run `./scripts/deploy-staging.sh` and confirm `cc-staging-api` (`/health` + `/ready`) and `cc-staging-web` (`/health` on port `8080`) report healthy.
3. Run `./scripts/deploy-staging.sh --rollback` and confirm previous container tags restore cleanly and `/health` passes.
4. If schema/data rollback is also required, restore the pre-deploy snapshot via `./scripts/restore-mongo.sh`.
