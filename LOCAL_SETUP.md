# Running Capacity Connect Locally

## Prerequisites

- **Node.js 20+** and **npm**
- **Docker & Docker Compose** (recommended for MongoDB replica set `rs0` + Redis), or local MongoDB (configured as replica set `rs0`) and Redis

## 1. Install Dependencies

```bash
npm install
```

## 2. Configure Environment

Copy the root environment template and fill in your values:

```bash
cp .env.example .env
```

Key variables in `.env`:

- **Database & Cache:** `MONGO_URI`, `REDIS_URL`
- **JWT Secrets (required, min 32 chars):** `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
- **Admin & UAT Seeds:** `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_UAT_PASSWORD`
- **Cloudinary Storage (optional in dev; falls back to stub URLs if unset):** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (or `CLOUDINARY_URL`)
- **Client URLs & Cookies:** `CLIENT_URL=http://localhost:3000`, `WEB_URL=http://localhost:3000`, `COOKIE_DOMAIN=localhost`

Optional Next.js client overrides can go in `client/.env.local` (see `client/.env.example`):

```bash
cp client/.env.example client/.env.local
```

---

## 3. Run the Project

### Option A: Local Node Dev Servers + Docker Databases (Recommended)

1. Start only MongoDB (`rs0`) and Redis in Docker:

   ```bash
   docker compose up -d mongo redis
   ```

2. Ensure your `.env` `MONGO_URI` includes `&directConnection=true` when connecting from the host to Docker's single-node replica set:

   ```dotenv
   MONGO_URI=mongodb://localhost:27017/capacity_connect?replicaSet=rs0&directConnection=true
   ```

3. Seed the admin account and starter subjects (or UAT sample data):

   ```bash
   npm run seed
   # Optional: also seed sample trainer, trainee, course, assessment & certificate
   npm run seed:uat --workspace=server
   ```

4. Start the API and Next.js frontend in two terminals:

   ```bash
   npm run dev:server   # Express API on http://localhost:5000
   npm run dev:client   # Next.js Portal on http://localhost:3000
   ```

> **Note:** On startup, the API server also idempotently seeds the admin user if `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` are set in `.env`.

### Option B: Full Docker Compose Stack

1. Make sure `.env` is present in the repository root with `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD`.
2. Build and start all services (`mongo`, `redis`, `api`, `web`):

   ```bash
   docker compose up -d --build
   ```

3. Seed starter subjects (and optional UAT data) inside the API container:

   ```bash
   docker compose exec api npm run seed
   # Optional UAT data:
   docker compose exec api npm run seed:uat
   ```

---

## 4. Access & Admin Login

- **Web App:** `http://localhost:3000`
- **Admin Login:** `http://localhost:3000/login` using `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` from `.env` (defaults in `.env.example`: `admin@capacity-connect.local` / `ChangeMe123!`)
- **API Health / Readiness:** `http://localhost:5000/health` and `http://localhost:5000/ready`
- **OpenAPI Docs:** `http://localhost:5000/api/v1/docs`

---

## 5. Useful Commands

```bash
# Background worker (optional, for email/certificate/analytics queues)
npm run worker --workspace=server

# Lint & format check
npm run lint

# Tests
npm test --workspace=server
npm test --workspace=client
npm run test:e2e

# Production build of Next.js client
npm run build
```

## Troubleshooting

- **MongoDB connection fails from host (`getaddrinfo ENOTFOUND mongo`):** add `&directConnection=true` to `MONGO_URI` in `.env` when MongoDB runs inside Docker Compose.
- **Login redirects back to `/login`:** access the app at `http://localhost:3000` (not `http://127.0.0.1:3000`) when `COOKIE_DOMAIN=localhost` is set in `.env`.
- **Port `3000` or `5000` already in use:** stop the Docker `api`/`web` containers (`docker compose stop api web`) before running `npm run dev:server` / `npm run dev:client`.
