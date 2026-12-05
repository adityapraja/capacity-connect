# Architecture.md — Capacity Connect

**Digital Capacity Building and Learning Management Portal**
Problem Statement ID: 26075 · Stack: MERN (MongoDB, Express, React, Node.js)

---

## 1. Architectural Goals

| Goal | How it is addressed |
|---|---|
| Secure | JWT access + refresh tokens, RBAC middleware, input validation, hashed passwords, rate limiting, helmet |
| Scalable | Stateless API, horizontal scaling behind a load balancer, indexed MongoDB collections, CDN/object storage for media |
| Accessible across devices | Responsive React UI (mobile-first), PWA-ready, WCAG 2.1 AA targets |
| Maintainable | Modular monolith with feature-based modules, layered backend (route → controller → service → repository) |
| Extensible | Clear module boundaries so modules can later be split into services |

**Style chosen: Modular Monolith + REST API + SPA.** For an organizational LMS with a single deployment, a modular monolith gives the fastest delivery with a clean path to microservices later.

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
  subgraph Client["Client (Browser / Mobile)"]
    SPA["React SPA (Vite)\nRedux Toolkit / React Query\nTailwind CSS"]
  end

  subgraph Edge["Edge"]
    CDN["CDN / Static Hosting"]
    LB["Nginx / Load Balancer\n(HTTPS, gzip, rate limit)"]
  end

  subgraph App["Application Tier (Node.js + Express)"]
    API["REST API /api/v1"]
    AUTH["Auth & RBAC"]
    MOD["Domain Modules"]
    JOBS["Scheduler (node-cron / BullMQ)"]
  end

  subgraph Data["Data Tier"]
    MDB[("MongoDB Atlas\nReplica Set")]
    REDIS[("Redis\ncache, sessions, queues")]
    S3[("Object Storage\nS3 / Cloudinary\nvideos, PDFs, PPTs, certificates")]
  end

  EXT["Email (SMTP / SendGrid)"]

  SPA --> CDN
  SPA -->|HTTPS JSON| LB --> API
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
| Frontend | React 18, Vite, React Router v6, Redux Toolkit **or** TanStack Query, Tailwind CSS, React Hook Form + Zod, Recharts (dashboards), Axios |
| Backend | Node.js 20 LTS, Express 4, Mongoose 8, Zod/Joi (validation), JWT, bcrypt, Multer (uploads), Helmet, cors, express-rate-limit, Winston + Morgan (logging) |
| Database | MongoDB (Atlas) |
| Cache / Queue | Redis (token blacklist, caching dashboards, BullMQ for email/deadline jobs) |
| File storage | AWS S3 or Cloudinary (pre-signed upload URLs; never store binaries in MongoDB) |
| PDF generation | PDFKit / Puppeteer (certificates) |
| Testing | Jest + Supertest (API), React Testing Library + Vitest (UI), Playwright (E2E) |
| DevOps | Docker, docker-compose, GitHub Actions CI/CD, Nginx, PM2 (non-container) |
| Docs | OpenAPI/Swagger generated from `API.md` conventions |

---

## 4. Repository Structure (Monorepo)

```
capacity-connect/
├── client/                         # React SPA
│   ├── src/
│   │   ├── app/                    # store, router, providers
│   │   ├── components/             # shared UI (Button, Modal, DataTable...)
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
│   │   │   ├── trainer-dashboard/
│   │   │   └── admin-dashboard/
│   │   ├── layouts/                # PublicLayout, DashboardLayout
│   │   ├── hooks/ · utils/ · services/api.js
│   │   └── pages/                  # Home, Login, Signup, 404...
│   └── vite.config.js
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
├── Architecture.md · PRD.md · API.md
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
  participant C as React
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
  A-->>C: accessToken (15m) + refresh cookie (7d, httpOnly)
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
| Tokens | Access JWT 15 min (Authorization header); refresh token 7 days in `httpOnly; Secure; SameSite=Strict` cookie, rotated on use, hashed in DB |
| Logout | Revoke refresh token; blacklist access token jti in Redis until expiry |
| Brute force | `express-rate-limit` (e.g. 5 login attempts/15 min per IP+email), temporary lockout |
| Input validation | Zod/Joi schema on every route; reject unknown fields |
| NoSQL injection | `express-mongo-sanitize`; never pass raw `req.body` to queries |
| XSS | React escaping, `helmet` CSP, sanitize rich text with DOMPurify / `sanitize-html` |
| CSRF | SameSite cookies + CSRF token on cookie-authenticated refresh endpoint |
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
- Code-splitting and lazy routes in React; image/video served via CDN.

**Scalability**
- Stateless Node instances (scale with PM2 cluster / containers).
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
- Mobile-first Tailwind breakpoints, semantic HTML, ARIA labels, keyboard navigation, color-contrast checks.

---

## 10. Frontend Architecture

- **Routing:** public (`/`, `/login`, `/signup`), protected by role: `/trainee/*`, `/trainer/*`, `/admin/*` using a `<ProtectedRoute roles={[...]}>` wrapper.
- **State:** server state via TanStack Query (caching, retries); client/UI state via Redux Toolkit slices (auth, UI).
- **API client:** single Axios instance with interceptors — attach access token, on `401 TOKEN_EXPIRED` call `/auth/refresh` once and retry.
- **Forms:** React Hook Form + Zod, mirroring server validation.
- **Key screens**

| Role | Screens |
|---|---|
| Public | Home (announcements, achievements, new content), Login, Signup, Course catalog |
| Trainee | Dashboard, Profile builder, My courses, Course detail, Learning resources, Assessments (list/attempt/result), Feedback, Certificates |
| Trainer | Dashboard, Profile, Questionnaire builder, Participation & performance, Library manager |
| Admin | Dashboard (charts), User approvals, Role management, Courses, Subjects, Competency matrix, Announcements manager, Audit logs |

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
  Dev[GitHub push] --> CI[GitHub Actions: lint, test, build, docker push]
  CI --> Stg[Staging]
  Stg -->|manual approval| Prod[Production]
  subgraph Prod
    N[Nginx + TLS] --> A1[API container 1]
    N --> A2[API container 2]
    A1 & A2 --> M[(MongoDB Atlas)]
    A1 & A2 --> R[(Redis)]
    A1 & A2 --> O[(S3/Cloudinary)]
    N --> F[React static build / CDN]
  end
```

**Environments:** `development` (docker-compose), `staging`, `production`.

**Sample `.env` (server)**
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
S3_BUCKET= S3_REGION= S3_ACCESS_KEY= S3_SECRET_KEY=
SMTP_HOST= SMTP_USER= SMTP_PASS= MAIL_FROM=
```

---

## 13. Testing Strategy

| Level | Tooling | Target |
|---|---|---|
| Unit | Jest / Vitest | Services (grading, competency score), utils ≥ 80% coverage |
| Integration | Supertest + mongodb-memory-server | Every endpoint incl. RBAC & validation |
| E2E | Playwright | Signup→approval→enroll→attempt→certificate |
| Security | OWASP ZAP, `npm audit` | CI gate |
| Load | k6 / Artillery | 500 concurrent users, p95 < 500 ms |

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

---

## 15. Future Enhancements

SCORM/xAPI import, live classes (WebRTC/Zoom API), question banks with random sampling, AI-based course/trainer recommendations, SSO (SAML/OIDC), multilingual UI, native mobile app (React Native) reusing the same API.
