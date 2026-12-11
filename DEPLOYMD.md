# Free Deployment Guide — Capacity Connect

This guide walks through deploying **Capacity Connect** completely free (`$0/month`) using managed cloud free tiers (**Option A — Recommended**), plus an alternative `$0` single-VM Docker setup using the repository's production Compose stack (**Option B**).

---

## Architecture Overview (Option A: Free Managed Cloud Tiers)

| Layer                       | Free Service                                      | Purpose                                                     | Free-Tier Limits to Watch                                                                         |
| --------------------------- | ------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Frontend (`client/`)**    | **Vercel (Hobby)**                                | Next.js 16 SSR + `/api/v1/[...path]` same-origin API proxy  | Serverless function timeout (`10s` on Hobby); non-commercial use                                  |
| **Backend API (`server/`)** | **Render (Free Web Service)** or **Koyeb (Free)** | Express 5 REST API (`/api/v1/*`, `/health`, `/ready`)       | Spins down after 15 min inactivity (~50s cold start on Render Free)                               |
| **Database**                | **MongoDB Atlas (M0 Free)**                       | Managed 3-node replica set (supports Mongoose transactions) | `512 MB` storage, shared CPU/RAM                                                                  |
| **Cache / Queue**           | **Upstash Redis (Free)**                          | Analytics cache + readiness check (`/ready`)                | Monthly/daily command quota (see [Background Worker note](#5-free-tier-limitations--workarounds)) |
| **File Storage**            | **Cloudinary (Free)**                             | Avatars, course thumbnails, certificates, library resources | `25` monthly credits (~25 GB bandwidth/storage)                                                   |
| **Email (Optional)**        | **Brevo / Resend / Gmail App Password**           | Verification, password reset & notification emails          | ~`100`–`300` emails/day (`jsonTransport` fallback logs JSON if omitted)                           |

---

## Step 1 — Provision Free External Services

### 1.1 MongoDB Atlas (M0 Free Replica Set)

Capacity Connect uses MongoDB multi-document transactions (`withTransaction`), which requires a replica set. Atlas **M0** provides a replica set out of the box.

1. Sign up at [MongoDB Atlas](https://www.mongodb.com/atlas) and create a **Free M0** cluster.
2. Under **Database Access**, create a database user (for example `cc_prod_user`) with **Read and write to any database** and save the password.
3. Under **Network Access**, click **Add IP Address** → **Allow Access from Anywhere** (`0.0.0.0/0`), because free Render/Vercel deployments use dynamic outbound IPs.
4. Click **Connect → Drivers** and copy your SRV connection string, adding a database name (`capacity_connect_prod`):
   ```text
   mongodb+srv://cc_prod_user:<PASSWORD>@<CLUSTER_HOST>/capacity_connect_prod?retryWrites=true&w=majority
   ```

z

### 1.2 Upstash Redis (Free Tier)

1. Sign up at [Upstash](https://upstash.com) and create a **Free Redis** database in the same region as your Render/Koyeb API service.
2. Copy the **TLS Redis URL** (`rediss://...`, note the double `s`):
   ```text
   rediss://default:<UPSTASH_PASSWORD>@<UPSTASH_ENDPOINT>:6379
   ```
   _(If `REDIS_URL` is broken or unreachable in production, `GET /ready` returns HTTP `503`.)_

### 1.3 Cloudinary (Free Tier)

1. Sign up at [Cloudinary](https://cloudinary.com).
2. From the **Dashboard / Programmable Media**, copy:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
     _(Alternatively, set `CLOUDINARY_URL=cloudinary://<API_KEY>:<API_SECRET>@<CLOUD_NAME>`.)_

### 1.4 SMTP Email (Optional)

- **Brevo** (free 300 emails/day), **Resend** SMTP, or a **Gmail App Password** (`smtp.gmail.com`, port `587`).
- If you leave `SMTP_HOST` empty, the server falls back to Nodemailer `jsonTransport` and continues working without sending real emails.

### 1.5 Generate JWT Secrets

Generate two distinct secrets (minimum 32 characters each):

```bash
node -e "console.log('JWT_ACCESS_SECRET=' + require('crypto').randomBytes(32).toString('hex')); console.log('JWT_REFRESH_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

---

## Step 2 — Deploy the Backend API (`server/`) on Render

1. Push your branch (`aditya` or `main`) to GitHub.
2. Open [Render Dashboard](https://dashboard.render.com) → **New +** → **Web Service** and connect your GitHub repository.
3. Configure the service:
   - **Name:** `capacity-connect-api`
   - **Root Directory:** `server`
   - **Runtime:** `Node`
   - **Region:** Closest to your MongoDB Atlas & Upstash region
   - **Branch:** `main` (or `aditya`)
   - **Build Command:** `npm install --omit=dev`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
   - **Health Check Path:** `/health`
4. Add **Environment Variables** in Render (set `NODE_VERSION=22` so Node 22 LTS is used for `ioredis` v6 and `express` v5):

| Key                     | Value                                       | Notes                                                                  |
| ----------------------- | ------------------------------------------- | ---------------------------------------------------------------------- |
| `NODE_VERSION`          | `22`                                        | Ensures Node 22 LTS on Render                                          |
| `NODE_ENV`              | `production`                                | Enables secure cookies (`Secure`) and prod hardening                   |
| `PORT`                  | `5000`                                      | Render overrides `PORT` automatically; keeping `5000` matches defaults |
| `MONGO_URI`             | `mongodb+srv://...`                         | From Step 1.1                                                          |
| `REDIS_URL`             | `rediss://default:...@...:6379`             | From Step 1.2                                                          |
| `JWT_ACCESS_SECRET`     | `<64-char hex>`                             | From Step 1.5                                                          |
| `JWT_REFRESH_SECRET`    | `<64-char hex>`                             | Different secret from `JWT_ACCESS_SECRET`                              |
| `ACCESS_TOKEN_TTL`      | `15m`                                       | Optional override                                                      |
| `REFRESH_TOKEN_TTL`     | `7d`                                        | Optional override                                                      |
| `CLIENT_URL`            | `https://your-app.vercel.app`               | Update right after Step 3                                              |
| `WEB_URL`               | `https://your-app.vercel.app`               | Update right after Step 3                                              |
| `API_PUBLIC_URL`        | `https://capacity-connect-api.onrender.com` | Your Render URL (used in OpenAPI docs)                                 |
| `COOKIE_DOMAIN`         | _(leave unset/empty)_                       | **Critical:** keep blank when Vercel proxies cookies to Render         |
| `STORAGE_PROVIDER`      | `cloudinary`                                | Required for file uploads                                              |
| `CLOUDINARY_CLOUD_NAME` | `<cloud-name>`                              | From Step 1.3                                                          |
| `CLOUDINARY_API_KEY`    | `<api-key>`                                 | From Step 1.3                                                          |
| `CLOUDINARY_API_SECRET` | `<api-secret>`                              | From Step 1.3                                                          |
| `SMTP_HOST`             | `smtp-relay.brevo.com`                      | Optional                                                               |
| `SMTP_PORT`             | `587`                                       | Default `587` (`465` uses TLS)                                         |
| `SMTP_USER`             | `<smtp-user>`                               | Optional                                                               |
| `SMTP_PASS`             | `<smtp-pass>`                               | Optional                                                               |
| `MAIL_FROM`             | `noreply@yourdomain.com`                    | Sender address                                                         |
| `SEED_ADMIN_EMAIL`      | `admin@yourdomain.com`                      | Auto-seeded on API startup                                             |
| `SEED_ADMIN_PASSWORD`   | `<strong-password>`                         | Initial admin password                                                 |
| `SENTRY_DSN`            | _(optional)_                                | Leave empty or add Sentry free DSN                                     |

5. Deploy and verify `https://<your-render-service>.onrender.com/health` returns `{"success":true,"data":{"status":"ok",...}}`.

---

## Step 3 — Deploy the Frontend (`client/`) on Vercel

1. Open [Vercel](https://vercel.com) → **Add New… → Project** and import your GitHub repository.
2. Configure **Project Settings**:
   - **Framework Preset:** `Next.js`
   - **Root Directory:** `client`
   - **Node.js Version:** `22.x` (Project Settings → General)
   - **Install Command / Build Command:** Leave default (`npm install` & `npm run build`).
     _(Note: `client/next.config.mjs` sets `output: 'standalone'` for Docker; Vercel builds `.next` cleanly from `client/` without changes.)_
3. Add **Environment Variables** in Vercel:

| Key                      | Value                                        | Notes                                                      |
| ------------------------ | -------------------------------------------- | ---------------------------------------------------------- |
| `INTERNAL_API_URL`       | `https://<your-render-service>.onrender.com` | Used by SSR (`serverApi.js`) and `/api/v1/[...path]` proxy |
| `NEXT_PUBLIC_APP_NAME`   | `Capacity Connect`                           | Public app title                                           |
| `NEXT_PUBLIC_ENABLE_MSW` | `false`                                      | Disables mock service worker in production                 |

4. Click **Deploy** and copy your Vercel URL (e.g. `https://capacity-connect.vercel.app`).

---

## Step 4 — Wire URLs, Run Migrations & Verify

1. **Update CORS URLs on Render:**
   Set `CLIENT_URL` and `WEB_URL` to your exact Vercel URL (`https://capacity-connect.vercel.app`, no trailing slash), keep `COOKIE_DOMAIN` unset, and trigger a manual redeploy on Render.

   > **Why `COOKIE_DOMAIN` must remain unset:** All browser requests go through the Next.js same-origin proxy (`/api/v1/[...path]/route.js`) with `sameSite: 'lax'` cookies (`auth.controller.js`). Leaving `COOKIE_DOMAIN` blank lets the browser accept forwarded `Set-Cookie` headers directly on your Vercel origin. If you later attach custom subdomains (e.g., `app.example.com` and `api.example.com`), you can set `COOKIE_DOMAIN=.example.com`.

2. **Run one-time migrations & starter subject seed from your local terminal:**
   The API server auto-seeds the initial Admin account on startup (`server/src/server.js`), and this runs indexes + starter subjects once against Atlas:

   ```bash
   NODE_ENV=production \
   MONGO_URI="mongodb+srv://cc_prod_user:<PASSWORD>@<CLUSTER_HOST>/capacity_connect_prod?retryWrites=true&w=majority" \
   SEED_ADMIN_EMAIL="admin@yourdomain.com" \
   SEED_ADMIN_PASSWORD="<strong-password>" \
   npm run migrate:up --workspace=server

   NODE_ENV=production \
   MONGO_URI="mongodb+srv://cc_prod_user:<PASSWORD>@<CLUSTER_HOST>/capacity_connect_prod?retryWrites=true&w=majority" \
   SEED_ADMIN_EMAIL="admin@yourdomain.com" \
   SEED_ADMIN_PASSWORD="<strong-password>" \
   npm run seed --workspace=server
   ```

   _(Note: `SEED_ENV=uat` is blocked whenever `NODE_ENV=production`.)_

3. **Smoke-test the live deployment:**
   - Open `https://<your-vercel-domain>` — home page SSR should load without errors.
   - Check `https://<your-render-service>.onrender.com/ready` — verify `"status":"ready"`, `"mongo":"connected"`, `"redis":"connected"`.
   - Visit `https://<your-vercel-domain>/login` and sign in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.
   - Upload an image or resource to confirm Cloudinary presigning works.

---

## 5. Free-Tier Limitations & Workarounds

- **Render Free Cold Starts (~50s):** Free Render services sleep after 15 minutes with no traffic. Users hitting the app after idle may see a `502 Upstream API unavailable` on the first request until Render wakes up. You can set up a free external monitor (such as UptimeRobot) pinging `https://<your-render-service>.onrender.com/health` every 14 minutes during active hours.
- **Background Worker (`workers.js`) & Upstash Quota:**
  - `server/src/workers.js` runs BullMQ repeatable jobs (`autoCloseQuestionnaires`, `autoSubmitExpired`, `deadlineReminder`, `nightlySnapshot`, `reconcileCounters`).
  - Render's free tier does **not** include an always-on Background Worker service, and BullMQ continuously polls Redis (which consumes Upstash free-tier daily/monthly commands quickly).
  - For a strict `$0` setup without a paid worker: skip running `workers.js` continuously, and trigger counter reconciliation manually as an Admin when needed via `POST /api/v1/admin/counters/reconcile`.
  - If you need the scheduled worker running 24/7 for free, use **Option B** below on a free cloud VM.

---

## Option B — Alternative `$0` Self-Hosted VM (Docker Compose)

If you have an **Oracle Cloud Always Free** VM (`ARM` / `AMD`) or **Google Cloud `e2-micro`** free VM with Docker & Docker Compose installed, you can run the entire stack (`mongo` replica set, `redis`, `api`, `worker`, `web`, `nginx`) together on one host using [docker-compose.prod.yml](file:///home/adityapraja/code/repos/capacity-connect/docker-compose.prod.yml):

1. Provision the VM, open ports `80` and `443` in your cloud firewall, and point your domain's `A` record to the VM's public IP.
2. Clone the repository and create `.env.production` from `.env.production.example`:
   ```bash
   git clone https://github.com/adityapraja/capacity-connect.git
   cd capacity-connect
   cp .env.production.example .env.production
   ```
3. Fill in `.env.production` (`MONGO_URI`, `REDIS_PASSWORD`, `REDIS_URL`, `CLIENT_URL`, `COOKIE_DOMAIN`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLOUDINARY_*`, `SEED_ADMIN_*`).
4. Place your Let's Encrypt / TLS certificates (`fullchain.pem`, `privkey.pem`) in `TLS_CERT_DIR` (`./certs`), then build and start the stack:
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
   docker compose -f docker-compose.prod.yml --env-file .env.production exec api npm run migrate:up
   docker compose -f docker-compose.prod.yml --env-file .env.production exec api npm run seed
   ```
5. Verify health via `https://<your-domain>/health` and `https://<your-domain>/ready`.
