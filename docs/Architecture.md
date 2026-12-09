# Architecture.md — Capacity Connect

**Digital Capacity Building and Learning Management Portal**
Problem Statement ID: 26075 · Stack: MERN + Next.js 15 App Router (MongoDB, Express, Next.js/React, Node.js)

---

## 1. Architectural Goals

| Goal | How it is addressed |
|---|---|
| Secure | JWT access (memory) + httpOnly refresh tokens, edge hint-cookie RBAC + API RBAC middleware, CSP/security headers, Zod validation, scrypt/bcrypt hashes, rate limiting, helmet |
| Scalable | Stateless API + standalone Next.js frontend containers behind Nginx, horizontal scaling, indexed MongoDB collections, CDN/object storage for media |
| Accessible across devices | Mobile-first responsive Next.js/React UI, SSR public catalog & verification pages, WCAG 2.1 AA targets |
| Maintainable | Modular monolith backend + feature-sliced Next.js App Router portal (`client/src/features/`) |
| Extensible | Clear module boundaries so modules can later be split into services |

**Style chosen: Modular Monolith + REST API + Next.js App Router SSR/Client Hybrid.** Gives fast delivery, SEO/SSR for public discovery, and clean service boundaries.

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
  subgraph Client["Client (Browser / Mobile)"]
    UI["Next.js App Router Client\\nRedux Toolkit / TanStack Query\\nTailwind CSS"]
  end

  subgraph Edge["Edge"]
    LB["Nginx Reverse Proxy\\n(HTTPS, gzip, routing)"]
  end

  subgraph Web["Web Tier (Node.js)"]
    NEXT["Next.js 15 Standalone (:3000)\\nSSR/ISR Public Pages + Edge Middleware"]
  end

  subgraph App["Application Tier (Node.js + Express)"]
    API["REST API /api/v1 (:5000)"]
    AUTH["Auth & RBAC"]
    MOD["Domain Modules"]
    JOBS["Scheduler (node-cron / BullMQ)"]
  end

  subgraph Data["Data Tier"]
    MDB[("MongoDB Atlas\\nReplica Set")]
    REDIS[("Redis\\ncache, sessions, queues")]
    S3[("Object Storage\\nS3 / Cloudinary\\nvideos, PDFs, PPTs, certificates")]
  end

  EXT["Email (SMTP / SendGrid)"]

  UI -->|"/ routes"| LB --> NEXT
  UI -->|"/api/v1 JSON"| LB --> API
  NEXT -->|"SSR public fetch"| API
  API --> AUTH
  API --> MOD
  MOD --> MDB
  MOD --> REDIS
  MOD --> S3
  JOBS --> MDB
  JOBS --> EXT
  MOD --> EXT
```

---

## 3. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router, standalone), React 18, Redux Toolkit (auth/UI state), TanStack Query (server state), Tailwind CSS, React Hook Form + Zod, Recharts (lazy client dynamic import), Axios |
| Backend | Node.js 20 LTS, Express 4, Mongoose 8, Zod (validation), JWT, scrypt/bcrypt, Multer (uploads), Helmet, cors, express-rate-limit, Winston + Morgan (logging) |
| Database | MongoDB (Atlas) |
| Cache / Queue | Redis (token blacklist, caching dashboards, BullMQ for email/deadline jobs) |
| File storage | AWS S3 or Cloudinary (pre-signed upload URLs; never store binaries in MongoDB) |
| PDF generation | PDFKit / Puppeteer (certificates) |
| Testing | Jest + Supertest (API), React Testing Library + Vitest + MSW (UI), Playwright (E2E/RBAC/CSP) |
| DevOps | Docker, docker-compose, GitHub Actions CI/CD, Nginx, PM2 (non-container) |
| Docs | OpenAPI/Swagger generated from `API.md` conventions |

---

## 4. Repository Structure (Monorepo)

```
capacity-connect/
├── client/                         # Next.js 15 App Router Portal
│   ├── src/
│   │   ├── app/                    # App Router segments: (public), (auth), (portal), (trainee), (trainer), (admin)
│   │   ├── components/             # shared UI (Button, Modal, DataTable, dynamic charts...)
│   │   ├── features/
│   │   │   ├── auth/
│   │   │   ├── profile/
│   │   │   ├── courses/
│   │   │   ├── enrollments/
│   │   │   ├── assessments/
│   │   │   ├── library/
│   │   │   ├── feedback/
│   │   │   ├── competency/
│   │   │   ├── notifications/
│   │   │   ├── trainer-monitoring/
│   │   │   ├── admin-users/
│   │   │   └── admin-analytics/
│   │   ├── layouts/                # AppShell, RoleGuard, ErrorBoundary
│   │   ├── lib/ · store/ · services/ · hooks/ · utils/
│   │   └── middleware.js           # Hint-cookie RBAC route guard
│   ├── next.config.mjs
│   └── Dockerfile
├── client-legacy/                  # Archived Vite SPA retained for one-release rollback
├── server/
│   ├── src/
│   │   ├── config/                 # env, db, redis, storage
│   │   ├── middlewares/            # auth, rbac, validate, error, upload, rateLimit
│   │   ├── modules/
│   │   │   ├── auth/               # routes, controller, service, validation
│   │   │   ├── users/
│   │   │   ├── profiles/
│   │   │   ├── courses/
│   │   │   ├── enrollments/
│   │   │   ├── assessments/        # questionnaires, questions, attempts
│   │   │   ├── library/
│   │   │   ├── feedback/
│   │   │   ├── competency/
│   │   │   ├── certificates/
│   │   │   ├── announcements/
│   │   │   ├── analytics/
│   │   │   └── audit/
│   │   ├── jobs/                   # deadline reminders, auto-close assessments
│   │   ├── utils/                  # ApiError, ApiResponse, asyncHandler, logger
│   │   ├── app.js
│   │   └── server.js
│   └── tests/
├── docker-compose.yml
├── .github/workflows/ci.yml
├── docs/                           # Architecture.md · PRD.md · API.md · Model.md · Agent.md
└── README.md
```

### Backend layering

```
Route  →  Middleware (auth, rbac, validate)  →  Controller  →  Service  →  Model (Mongoose)
                                                    │              │
                                          HTTP concerns only   Business rules, transactions
```

- **Controllers** parse request/response only.
- **Services** hold business logic and are unit-testable without HTTP.
- **Models** hold schema, indexes, and instance helpers only.

---

## 5. Roles and Access Control (RBAC)

| Role | Description | Key permissions |
|---|---|---|
| `trainee` | Learner | Own profile, enroll, view resources, attempt assessments, give feedback, view own certificates |
| `trainer` | Content/assessment owner | Own profile, create/manage questionnaires, upload library content, view trainee participation & performance for own courses |
| `admin` | Platform administrator | Approve/reject users, manage roles, manage courses, dashboards, publish announcements, competency mapping, audit logs |

**Account lifecycle:** `pending → approved | rejected | suspended`. A newly signed-up user is `pending`; login is blocked until an admin approves (the login response returns a clear `ACCOUNT_PENDING` error).

**Enforcement:** `authenticate` middleware validates JWT → `authorize(...roles)` middleware checks role → service layer checks **ownership** (e.g. trainer can only edit own questionnaire).

---

## 6. Data Model (MongoDB / Mongoose)

```mermaid
erDiagram
  USER ||--o| PROFILE : has
  USER ||--o{ ENROLLMENT : makes
  COURSE ||--o{ ENROLLMENT : receives
  USER ||--o{ COURSE : "trains (trainer)"
  COURSE ||--o{ QUESTIONNAIRE : contains
  QUESTIONNAIRE ||--o{ QUESTION : has
  QUESTIONNAIRE ||--o{ ATTEMPT : receives
  USER ||--o{ ATTEMPT : submits
  USER ||--o{ LIBRARY_ITEM : uploads
  COURSE ||--o{ FEEDBACK : receives
  USER ||--o{ FEEDBACK : gives
  ENROLLMENT ||--o| CERTIFICATE : earns
  SUBJECT ||--o{ COURSE : classifies
  SUBJECT ||--o{ COMPETENCY : mapped
  USER ||--o{ COMPETENCY : "trainer skill"
  USER ||--o{ ANNOUNCEMENT : "admin posts"
```

### 6.1 Core collections

**users**
```js
{
  _id, name, email (unique, lowercase), passwordHash,
  role: 'trainee' | 'trainer' | 'admin',
  status: 'pending' | 'approved' | 'rejected' | 'suspended',
  organization, designation, phone,
  lastLoginAt, approvedBy, approvedAt,
  createdAt, updatedAt
}
// Indexes: { email: 1 } unique, { role: 1, status: 1 }
```

**profiles** (1:1 with user)
```js
{
  user: ObjectId(users) unique,
  headline, bio, avatarUrl,
  qualifications: [{ degree, institution, year }],
  experience: [{ title, organization, from, to, description }],
  interests: [String],
  skills: [{ name, level: 'beginner'|'intermediate'|'advanced' }],
  certificates: [{ title, issuer, issuedOn, fileUrl }]   // externally earned
}
```

**subjects**
```js
{ name (unique), code, description, isActive }
```

**courses**
```js
{
  title, slug, description, subject: ObjectId(subjects),
  trainers: [ObjectId(users)], thumbnailUrl,
  level, durationHours, startDate, endDate,
  status: 'draft'|'published'|'archived',
  capacity, passPercentage, createdBy
}
// Indexes: { slug:1 } unique, { subject:1, status:1 }, text index on title+description
```

**enrollments**
```js
{
  course, trainee, status: 'enrolled'|'in_progress'|'completed'|'dropped',
  progressPercent, enrolledAt, completedAt
}
// Unique compound index: { course:1, trainee:1 }
```

**questionnaires** (subject-wise MCQ sets)
```js
{
  title, course, subject, createdBy (trainer),
  instructions, durationMinutes, totalMarks, passMarks,
  opensAt, deadline,                      // deadline enforced server-side
  maxAttempts, shuffleQuestions,
  status: 'draft'|'published'|'closed'
}
```

**questions**
```js
{
  questionnaire, text, options: [{ id, text }],
  correctOptionIds: [String],             // never returned to trainee before submission
  marks, explanation, order
}
```

**attempts**
```js
{
  questionnaire, trainee, startedAt, submittedAt,
  answers: [{ question, selectedOptionIds }],
  score, percentage, passed, status: 'in_progress'|'submitted'|'auto_submitted'
}
// Index: { questionnaire:1, trainee:1 }
```

**library_items** (Trainer Library)
```js
{
  title, description, type: 'video'|'presentation'|'document'|'link',
  subject, course (optional), uploadedBy,
  file: { url, key, mimeType, sizeBytes }, externalUrl,
  tags: [String], visibility: 'enrolled'|'all_trainees',
  downloads, views
}
```

**feedback**
```js
{ course, trainee, targetType: 'course'|'trainer'|'content', targetId,
  rating (1–5), comment, isAnonymous }
// Unique: one feedback per (trainee, targetType, targetId)
```

**competencies** (competency mapping)
```js
{
  trainer: ObjectId(users), subject: ObjectId(subjects),
  proficiency: 1–5, yearsOfExperience, certifications: [String],
  verifiedBy (admin), verifiedAt
}
// Unique compound: { trainer:1, subject:1 }
```

**certificates** (issued by platform)
```js
{ enrollment, trainee, course, certificateNo (unique), issuedAt, pdfUrl, verificationCode }
```

**announcements** (home page content)
```js
{
  type: 'notification'|'announcement'|'achievement'|'new_content',
  title, body, link, imageUrl, pinned,
  publishAt, expiresAt, publishedBy
}
```

**notifications** (per-user in-app) · **audit_logs** (who/what/when for admin actions) · **refresh_tokens** (hashed token, userAgent, ip, expiresAt, revokedAt).

---

## 7. Key Flows

### 7.1 Signup → Approval → Login
```mermaid
sequenceDiagram
  participant U as User
  participant C as Next.js Client
  participant A as API
  participant D as MongoDB
  participant AD as Admin
  U->>C: Fill signup (role requested)
  C->>A: POST /auth/register
  A->>D: Create user {status: pending}
  A-->>C: 201 "Awaiting approval"
  AD->>A: PATCH /admin/users/:id/approve
  A->>D: status = approved + audit log
  A-->>U: Email notification
  U->>A: POST /auth/login
  A-->>C: accessToken (15m in memory) + refresh & hint cookies
```

### 7.2 Assessment attempt with deadline
1. Trainee calls `POST /questionnaires/:id/attempts` → server verifies enrollment, window (`opensAt ≤ now ≤ deadline`), and attempt limit; stores `startedAt`.
2. Questions are returned **without** correct answers.
3. `POST /attempts/:id/submit` → server grades; rejects if past `startedAt + duration` (small grace allowed) or deadline.
4. A scheduled job auto-submits abandoned attempts and closes questionnaires past deadline.

### 7.3 Competency mapping
`GET /competency/match?subject=<id>` ranks trainers by score:

```
score = 0.5 * proficiency/5
      + 0.2 * min(yearsOfExperience, 10)/10
      + 0.2 * avgTrainerRating/5
      + 0.1 * verifiedBonus
```
Admin can also view a **subject × trainer matrix** to spot coverage gaps (subjects with no trainer ≥ level 3).

### 7.4 Certification
On `completed` enrollment (progress 100% and all mandatory assessments passed) → job generates certificate PDF → stores to object storage → notifies trainee.

---

## 8. Authentication & Security

| Concern | Design |
|---|---|
| Password storage | Native `scrypt` (non-blocking OpenSSL KDF; backward-compatible with `bcrypt` cost 12); min length 8 with complexity check |
| Tokens | Access JWT 15 min (Authorization header, Redux memory only); refresh token 7 days in `httpOnly; Secure; SameSite=Strict` cookie, rotated on use, hashed in DB; non-sensitive `cc_auth`/`cc_role` hint cookies for edge redirects |
| Logout | Revoke refresh token; clear hint cookies; blacklist access token jti in Redis until expiry |
| Brute force | `express-rate-limit` (e.g. 5 login attempts/15 min per IP+email), temporary lockout |
| Input validation | Zod schema on every route; reject unknown fields |
| NoSQL injection | `express-mongo-sanitize`; never pass raw `req.body` to queries |
| XSS | React escaping, Next.js + Helmet CSP headers, sanitize rich text with DOMPurify / `sanitize-html` |
| CSRF | SameSite cookies + same-origin proxy (`/api/v1/*`) + open-redirect validation on `next` query params |
| File uploads | Whitelist MIME + extension, size limits, antivirus scan hook, pre-signed URLs, private buckets with signed download URLs |
| Transport | HTTPS only, HSTS |
| Secrets | `.env` locally, secret manager in production; never committed |
| Auditing | `audit_logs` for approvals, role changes, deletions, publishing |
| Privacy | Anonymous feedback hides trainee identity from trainers; PII minimized in logs |

---

## 9. Non-Functional Architecture

**Performance**
- Pagination on all list endpoints; lean queries and projections.
- Redis caching for homepage announcements and dashboard aggregates (TTL 60–300 s).
- MongoDB aggregation pipelines for analytics, backed by compound indexes.
- SSR/ISR for public discovery routes, `next/dynamic` lazy loading for Recharts dashboards; image/video served via CDN.

**Scalability**
- Stateless Node instances for API (`5000`) and standalone Next.js (`3000`).
- Session state in Redis, not memory.
- Background work (emails, certificates, auto-submit) off request path via BullMQ.
- Mongo read replicas for analytics if needed.

**Reliability**
- Health endpoints `/health` and `/ready`; graceful shutdown.
- Daily Mongo backups; object storage versioning.
- Centralized error handler with correlation IDs.

**Observability**
- Winston JSON logs → ELK / CloudWatch; Morgan request logs.
- Metrics (Prometheus `prom-client`) and error tracking (Sentry).

**Accessibility & responsiveness**
- Mobile-first Tailwind breakpoints, semantic HTML (`<main>`, `<h1>`), ARIA labels, keyboard navigation, color-contrast checks.

---

## 10. Frontend Architecture (Next.js 15 App Router)

- **Routing:** App Router route groups for `(public)` (SSR/ISR: `/`, `/courses`, `/courses/[id]`, `/certificates/verify`, `/help`), `(auth)` (`/login`, `/signup`, `/forgot-password`, `/reset-password`, `/pending-approval`, `/verify-email`), and role-protected workspaces (`/trainee/*`, `/trainer/*`, `/admin/*`, shared `(portal)/*`) enforced by `middleware.js` hint-cookie redirects and client `<RoleGuard>`.
- **Server vs Client Components:** Public pages default to Server Components (`serverGet` calling `INTERNAL_API_URL` directly); interactive workspaces use `'use client'` modules consuming TanStack Query + Redux Toolkit via the shared Axios instance (`services/api.js`) through same-origin `/api/v1/*` rewrites (dev) or Nginx (staging/prod).
- **API client:** single Axios instance with single-flight `401 TOKEN_EXPIRED` refresh mutex (`withCredentials: true`, retry once, otherwise logout & clear session).
- **Forms:** React Hook Form + Zod, mirroring server validation.
- **Key screens**

| Role | Screens |
|---|---|
| Public | Home (SSR announcements, featured courses & resources), Course catalog & detail (SSR), Certificate verification, Help |
| Trainee | Dashboard, Profile builder, My courses, Course detail, Learning resources, Assessments (list/attempt/result), Feedback, Certificates, Notifications, Settings |
| Trainer | Dashboard, Profile, Questionnaire builder, Participation & performance, Library manager, Competency, Feedback |
| Admin | Dashboard (lazy Recharts), User approvals, Role management, Courses, Subjects, Competency matrix, Announcements manager, Moderation, Reports, Audit logs |

---

## 11. Background Jobs

| Job | Schedule | Action |
|---|---|---|
| `assessmentDeadlineReminder` | hourly | Notify trainees 24h / 1h before deadline |
| `autoCloseQuestionnaires` | every 5 min | Set `closed` after deadline; auto-submit open attempts |
| `certificateGenerator` | event-driven | Build PDF, upload, notify |
| `announcementPublisher` | every minute | Publish scheduled / expire old announcements |
| `analyticsSnapshot` | nightly | Pre-compute dashboard aggregates |

---

## 12. Deployment Architecture

```mermaid
flowchart TB
  Dev[GitHub push] --> CI[GitHub Actions: lint, test, Next build + Playwright, docker scan]
  CI --> Stg[Staging]
  Stg -->|manual approval| Prod[Production]
  subgraph Prod
    N[Nginx + TLS] --> W[Next.js Web container :3000]
    N --> A1[API container 1 :5000]
    N --> A2[API container 2 :5000]
    A1 & A2 --> M[(MongoDB Atlas)]
    A1 & A2 --> R[(Redis)]
    A1 & A2 --> O[(S3/Cloudinary)]
  end
```

**Environments:** `development` (docker-compose), `staging`, `production`.

**Sample `.env` (server + client)**
```
NODE_ENV=production
PORT=5000
MONGO_URI=
REDIS_URL=
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL=7d
CLIENT_URL=https://app.example.org
WEB_URL=https://app.example.org
INTERNAL_API_URL=http://api:5000
NEXT_PUBLIC_APP_NAME="Capacity Connect"
S3_BUCKET= S3_REGION= S3_ACCESS_KEY= S3_SECRET_KEY=
SMTP_HOST= SMTP_USER= SMTP_PASS= MAIL_FROM=
```

---

## 13. Testing Strategy

| Level | Tooling | Target |
|---|---|---|
| Unit | Jest / Vitest | Services (grading, competency score), utils, frontend hooks & Axios refresh interceptor ≥ 80% coverage |
| Integration | Supertest + mongodb-memory-server; Vitest + MSW | Every API endpoint incl. RBAC & validation; frontend feature flows |
| E2E | Playwright | Signup→approval→enroll→attempt→certificate; RBAC middleware matrix; CSP/security headers; mobile/desktop layout |
| Security | `npm audit`, Trivy, CSP headers | CI gate |
| Load | k6 / custom runner | 500 concurrent users, p95 < 500 ms |

---

## 14. Architecture Decision Records (summary)

| # | Decision | Rationale |
|---|---|---|
| ADR-1 | Modular monolith over microservices | Small team, faster delivery, easy to split later |
| ADR-2 | Object storage for media | Keeps DB small; CDN delivery; signed access |
| ADR-3 | Separate `questions` collection | Allows large MCQ banks, avoids 16 MB doc limit, hides answers cleanly |
| ADR-4 | Short-lived access + rotating refresh tokens | Limits token theft impact |
| ADR-5 | Admin approval gate on signup | Required by problem statement; organizational control |
| ADR-6 | Server-side deadline enforcement | Client clocks cannot be trusted |
| ADR-7 | Next.js 15 App Router cutover (`client/`) | SSR public discovery, Edge RBAC middleware redirects, smaller split dashboard bundles |

---

## 15. Future Enhancements

SCORM/xAPI import, live classes (WebRTC/Zoom API), question banks with random sampling, AI-based course/trainer recommendations, SSO (SAML/OIDC), multilingual UI, native mobile app (React Native) reusing the same API.
