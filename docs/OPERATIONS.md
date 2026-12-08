# Operations, Security & Staging Backup Guide

## 1. Security Baseline

- **API HTTP Security Headers ([app.js](../server/src/app.js)):**
  - Helmet configured with strict `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `Strict-Transport-Security` (1 year, `includeSubDomains`), and `Referrer-Policy: strict-origin-when-cross-origin`.
  - Express `mongoSanitize()` strips `$` / `.` operators from user input; JSON bodies capped at `1mb`.
  - API rate limiter enforces 300 req / 15 min per client IP (`trust proxy: 1`).
- **Nginx Reverse Proxy Headers ([nginx.conf](../client/nginx.conf)):**
  - `server_tokens off`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy`, and Content Security Policy (`default-src 'self'`).
- **Automated Supply Chain & CI Performance ([ci.yml](../.github/workflows/ci.yml)):**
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

## 3. Staging Deployment, Migrations & Rollback Rehearsal

Use [deploy-staging.sh](../scripts/deploy-staging.sh) with [docker-compose.staging.yml](../docker-compose.staging.yml) for repeatable staging deploys and instant image rollback:

```bash
# 0. Configure staging environment variables (.env.staging -> .env) and validate compose config
cp .env.staging.example .env
docker compose -f docker-compose.staging.yml config

# 1. Dry-run rehearsal (validates compose config without mutating containers)
./scripts/deploy-staging.sh --dry-run
./scripts/deploy-staging.sh --rollback --dry-run

# 2. Deploy staging (snapshots existing api/web images as :rollback, builds, waits for /health)
./scripts/deploy-staging.sh

# 3. Manual or post-deploy rollback rehearsal (restores :rollback tags and verifies /health)
./scripts/deploy-staging.sh --rollback
```

### Database Schema & Index Migrations

Schema/index migrations follow the `migrate-mongo` layout under `server/migrations/` and are tracked in MongoDB's `changelog` collection via `server/src/scripts/migrate.js` (`server/migrate-mongo-config.js`):

```bash
# Check migration status, apply pending migrations, or revert the last applied migration
npm run migrate:status --prefix server
npm run migrate:up --prefix server
npm run migrate:down --prefix server

# Inside the staging API container:
docker compose -f docker-compose.staging.yml exec api npm run migrate:up
docker compose -f docker-compose.staging.yml exec api npm run migrate:status
```

### Rollback Rehearsal Steps

1. Take an encrypted pre-deploy MongoDB snapshot via `./scripts/backup-mongo.sh ./backups`.
2. Run `./scripts/deploy-staging.sh` and confirm `cc-staging-api` (`/health` + `/ready`) and `cc-staging-web` (`/health` on port `8080`) report healthy.
3. Run `./scripts/deploy-staging.sh --rollback` and confirm previous container tags restore cleanly and `/health` passes.
4. If schema/data rollback is also required, revert the last index migration (`npm run migrate:down --prefix server`) or restore the pre-deploy snapshot via `./scripts/restore-mongo.sh`.

---

## 4. Seeds & Data Integrity Verification

Seed scripts (`server/src/seeds/index.js`) are idempotent and support both production baseline (`admin` + canonical `subjects`) and UAT verification (`trainer.uat@capacity-connect.local`, `trainee.uat@capacity-connect.local`, published course, completed enrollment, questionnaire, submitted attempt, and verified certificate). Note: non-production seeds (`SEED_ENV=uat`) are explicitly blocked when `NODE_ENV=production`.

```bash
# Production / staging baseline seed (admin + subjects)
npm run seed --prefix server
docker compose -f docker-compose.staging.yml exec api npm run seed

# UAT end-to-end dataset seed (non-production environments only)
npm run seed:uat --prefix server
```

Automated data integrity & counter reconciliation checks detect orphaned references (enrollments, attempts, certificates) and drift in denormalized fields (`courses.enrolledCount`, `courses.avgRating`, `courses.ratingCount`, `questionnaires.questionCount`, `questionnaires.totalMarks`):

```bash
# Read-only integrity audit (exits non-zero if orphaned references or drift exist)
npm run verify:integrity --prefix server
docker compose -f docker-compose.staging.yml exec api npm run verify:integrity

# Apply counter fixes during verification
node server/src/scripts/verify-data-integrity.js --fix
```

---

## 5. Production Observability & Readiness Probes

- **Liveness (`GET /health`)**: Returns `200` with service status, uptime, and timestamp.
- **Readiness (`GET /ready`)**: Verifies active MongoDB connectivity (`readyState === 1`), executes a Redis `PING` when `REDIS_URL` is configured (outside `NODE_ENV=test`), and reports rolling latency metrics (`metrics.window5m`, `alerts`). Returns `503` with `status: 'not_ready'` whenever MongoDB is disconnected or Redis is `'unreachable'`.
- **Sentry Alert Rules (`server/src/config/sentry.js`)**: Filters 4xx client errors while capturing 5xx spikes, elevated API p95 latency, slow DB/pool queries, and BullMQ job failures.

Run the observability check against the app or staging target:

```bash
npm run verify:observability --prefix server
docker compose -f docker-compose.staging.yml exec api npm run verify:observability
```

---

## 6. Pre-Launch Verification & Lighthouse Performance Gate

1. `npm test --prefix server -- --runInBand` — all backend unit & integration suites pass.
2. `npm test --prefix client` — all frontend unit & component suites pass.
3. `npm run lint` — ESLint and Prettier pass with zero warnings/errors.
4. `npm run build --prefix client` — Vite production bundle splits feature routes via `React.lazy`, isolates `msw` to `DEV` only, and emits clean vendor/route chunks without circular-chunk or oversize warnings.
5. **Reproducible CI Lighthouse Audit (>= 90 target across Performance, Accessibility, Best Practices, and SEO):**

```bash
npx vite preview client --port 4173 --host 127.0.0.1 --strictPort &
PREVIEW_PID=$!
npx lighthouse http://127.0.0.1:4173/ \
  --chrome-flags="--headless=new --no-sandbox" \
  --only-categories=performance,accessibility,best-practices,seo \
  --preset=desktop \
  --output=json --output-path=./lighthouse-report.json
kill $PREVIEW_PID
```

---

## 7. Production Deployment, TLS, Load Testing & Rollback Plan

### Environment & TLS Certificates

1. Copy [`.env.production.example`](../.env.production.example) to `.env.production` on the production host and fill strong secrets (32+ char JWT keys, database URIs, Redis password, S3/SMTP credentials).
2. Provision TLS certificates (e.g., Let's Encrypt `fullchain.pem` and `privkey.pem`) under `${TLS_CERT_DIR:-./certs}`. [`nginx.prod.conf`](../client/nginx.prod.conf) enforces HTTP → HTTPS redirection, TLSv1.2/TLSv1.3, HSTS (`max-age=31536000; includeSubDomains`), strict CSP, and reverse-proxies `/api/`, `/health`, and `/ready` to the API container.

### Deploying & Rolling Back Production

```bash
# Validate production compose stack and dry-run deploy/rollback paths
./scripts/deploy-prod.sh --dry-run
./scripts/deploy-prod.sh --rollback --dry-run

# Deploy: backs up MongoDB -> snapshots :rollback tags -> builds & starts stack -> runs migrate:up & seed -> probes /ready & verify:observability
./scripts/deploy-prod.sh

# Roll back application containers on failure or operator command
./scripts/deploy-prod.sh --rollback
```

- **CI/CD Automation ([deploy-production.yml](../.github/workflows/deploy-production.yml)):** Triggered on `v*` release tags or manual `workflow_dispatch` (`deploy` / `rollback`). Validates `docker-compose.prod.yml`, scans both `api` and `web` production images with Trivy (`CRITICAL,HIGH`, `exit-code: 1`), and runs `./scripts/deploy-prod.sh` over SSH when `production` environment secrets are set.
- **Database Rollback:** If an index or schema change must be reverted alongside container rollback, run `docker compose -f docker-compose.prod.yml exec api npm run migrate:down` or restore the pre-deploy encrypted snapshot via `./scripts/restore-mongo.sh`.

### Load Testing (500 Concurrent Users, p95 < 500 ms) & OpenAPI Docs

```bash
# Local 500-concurrent-user benchmark against isolated Express + MongoMemoryServer
npm run test:load

# Staging / production k6 500-VU run
k6 run -e BASE_URL=https://api.capacity-connect.example.org loadtest/k6-500vu.js
```

- **OpenAPI 3.1 Contract:** Live specification is served at `GET /api/v1/docs/openapi.json` (and interactive reference at `GET /api/v1/docs`), dynamically generated from mounted Express routes and Zod schemas and verified against [`API.md`](./API.md) in automated tests.
