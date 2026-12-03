# TEAM_PLAN_BALANCED.md — Capacity Connect (Cross-Cutting Work Split Three Ways)

Team: **3 members** · Duration: **8 weeks** · Stack: MERN
References: `Architecture.md`, `PRD.md`, `API.md`, `Model.md`

**Problem fixed:** in `TEAM_PLAN_SHUFFLED.md`, Member 3 carried the project infrastructure, security, *and* logging/audit on top of a full domain. This version splits those **cross-cutting responsibilities across all three members**, and rebalances domains using estimated person-days so each member lands at roughly the same total.

---

## 1. Where the Cross-Cutting Work Went

### 1.1 Infra, Logs, Security — now shared

| Cross-cutting area | Item | Owner |
|---|---|---|
| **Infra** | Monorepo, linting, Docker/compose, CI/CD pipeline, staging + production deployment, backups & restore | **M1** |
| **Infra** | Express skeleton: config, `ApiError`/`ApiResponse`, async handler, central error handler, `validate` middleware, rate limiter, Helmet/CORS | **M2** |
| **Infra** | Uploads (presigned URLs, storage service) | **M1** |
| **Logs** | Audit logs (model, writer service, endpoint, viewer UI) | **M1** |
| **Logs** | Application observability: Winston/Morgan structured logs, request IDs, health/ready, Sentry, log shipping, alerts | **M2** |
| **Logs** | In-app notifications + email | **M3** |
| **Security** | AuthN/AuthZ: JWT, refresh rotation, CSRF, lockout, RBAC middleware, session handling, upload-type abuse checks | **M3** |
| **Security** | Input & data security: validation coverage, NoSQL-injection sanitizing, rate-limit tuning, answer-key leak protection, XSS sanitizing of rich text | **M2** |
| **Security** | Platform security: dependency audit, secrets management, headers/CSP, TLS, Docker image scan, DB privileges, backups encryption | **M1** |
| **Quality** | Test harness (Jest/Supertest/memory-server) | **M2** |
| **Quality** | Playwright E2E, final security sign-off coordination | **M3** |
| **Quality** | Load test, OpenAPI/Swagger, migrations & seed data | **M1** (load, OpenAPI), **M2** (migrations, seed) |

> Each member also writes **RBAC and ownership tests for their own domain** (so security testing is distributed, not centralized).

### 1.2 Security checklist ownership (OWASP-aligned)

| OWASP-style item | Owner |
|---|---|
| Broken access control (RBAC, ownership checks) | M3 builds middleware; **each owner tests own endpoints** |
| Cryptographic failures (hashing, TLS, secrets) | M3 (hashing/tokens), M1 (TLS/secrets) |
| Injection (NoSQL, XSS) | M2 |
| Insecure design (deadline/answer-key rules) | M2 |
| Security misconfiguration (headers, CSP, Docker, CORS) | M1 (headers/CSP/Docker), M2 (CORS/Helmet code) |
| Vulnerable components (`npm audit`, image scan) | M1 |
| Auth failures (lockout, rotation, CSRF) | M3 |
| Integrity failures (CI/CD, signed artifacts) | M1 |
| Logging & monitoring failures | M1 (audit), M2 (app logs, Sentry) |
| SSRF / file upload abuse | M3 (type/size abuse), M1 (storage/signed URL config) |

---

## 2. Final Domain + Cross-Cutting Split

| | **Member 1 — Content, Competency & DevOps** | **Member 2 — Enrollment, Assessment & Backend Foundation** | **Member 3 — Identity, Notifications & Insights** |
|---|---|---|---|
| **Domain modules** | Subjects, Courses, Competency mapping, Trainer Library, Announcements & Homepage, Feedback (+ moderation hooks) | Enrollments & progress, Questionnaires, Questions (+CSV), Attempts & grading, Trainer monitoring, Certificates, Background jobs | Auth, Admin user approval & roles, Profiles, Admin analytics & reports |
| **Cross-cutting modules** | Repo/Docker/CI-CD/deploy/backups, Uploads, Audit logs, Load test, OpenAPI | Express skeleton & middleware, Observability (logs/Sentry/health), Test harness, Migrations & seed | Notifications + email, Security coordination (AuthN/AuthZ, CSRF), Playwright E2E |
| **Mongoose models** | `subjects`, `courses`, `competencies`, `library_items`, `announcements`, `feedback`, `audit_logs` | `enrollments`, `questionnaires`, `questions`, `attempts`, `certificates`, `counters` | `users`, `profiles`, `refresh_tokens`, `password_reset_tokens`, `notifications` |
| **Approx. API endpoints** | ~42 (Subjects 4, Courses 8, Competency 7, Library 7, Announcements 6, Home 1, Feedback 5, Uploads 1, Audit 3) | ~34 + 5 internal jobs | ~42 (Auth 8, Admin users 9, Profiles ~14, Notifications 3, Analytics/Reports ~8) |
| **Frontend screens** | Admin subjects/courses, Course catalog & detail, Competency editor/match/matrix, Library, Homepage, Announcement manager, Feedback UI, Audit log viewer | Enroll/My Learning, Questionnaire builder, Assessment list, Attempt screen, Results, Trainer dashboard, Certificates & verify page | Login, Signup, Reset, Pending notice, Profile builder, Admin approvals & users, Notification bell/page, Admin dashboard & reports |
| **Shared frontend foundation (Phase 0)** | Tailwind theme + component library | App shell: Vite/React/Router, Axios + refresh interceptor, `ProtectedRoute`, role route map | Layouts, MSW mocks, chart wrappers, form helpers, a11y baseline |

### 2.1 Estimated person-days (balance check)

| Work | M1 | M2 | M3 |
|---|---|---|---|
| Domain modules (backend + frontend) | 17 | 21.5 | 14 |
| Infra / DevOps (repo, CI/CD, deploy, backups) | 6 | — | — |
| Express skeleton & middleware | — | 3 | — |
| Observability (logs, Sentry, health) | — | 1.5 | — |
| Audit logs | 1.5 | — | — |
| Uploads | 1.5 | — | — |
| Notifications + email | — | — | 3 |
| Test harness | — | 1.5 | — |
| Security coordination (AuthN/AuthZ hardening, CSRF) | — | — | 3 |
| Analytics & reports | (counted in domain) | | (counted in domain) |
| Load test + OpenAPI | 3 | — | — |
| Migrations + seed | — | 1.5 | — |
| Playwright E2E | — | — | 3 |
| Platform & data security items (Sec. 1.2) | in DevOps | in skeleton/jobs | in security coordination |
| Admin analytics (extra weighting) | — | — | 5 |
| **Total** | **≈ 29** | **≈ 29** | **≈ 28** |

> M3's domain number looks small because Analytics is listed separately above (5 days). M2 has the hardest *logic* (grading, completion rules, jobs); M1 has the widest *surface* (content-facing UI); M3 has the most *security-critical* code (auth) plus data-heavy dashboards.

### 2.2 Collaboration interfaces (updated)

| Consumer → Provider | Interface |
|---|---|
| M1, M3 → M2 | `validate(schema)`, `ApiError`, `ApiResponse`, `asyncHandler`, `errorHandler`, `logger` |
| M1, M2 → M3 | `authenticate`, `authorize(roles)`, `notificationService.notify(userId, payload)` |
| M2, M3 → M1 | `auditService.log({actor, action, entity, before, after})`, `uploadService.presign()` |
| M1 → M2 | `enrollmentService.isEnrolled(traineeId, courseId)`, `enrollmentService.markResourceComplete(traineeId, itemId)` |
| M2 → M1 | `courseService.getTrainers(courseId)`, `courseService.getById()` |
| M3 (analytics) → M1, M2 | read-only aggregations over `courses`, `enrollments`, `attempts`, `feedback`, `certificates` via exported models |
| M3 (profiles) ↔ M1 | `competencyService.getForTrainer(userId)` for trainer public profile |

Stub signatures for all of these are committed in **Phase 0**.

---

## 3. Shared Responsibilities & Working Agreements

| Shared task | Owner(s) |
|---|---|
| Code review | Round-robin: M1 → M2 → M3 → M1 |
| Team lead / release manager | Rotates weekly (W1 M1, W2 M2, W3 M3, …) |
| Stand-up facilitator | Rotates daily |
| Docs sync (`API.md`, `Model.md`) | Each member for their own domain, in the same PR |
| Friday bug triage | Rotates weekly |
| RBAC/ownership tests | Each member for own endpoints |

- **Branching:** `main` (protected) ← `develop` ← `feature/<domain>-<desc>`; Conventional Commits.
- **PRs:** 1 reviewer, CI green, < 400 lines preferred, reference requirement ID.
- **Definition of Done:** acceptance criteria met · `API.md` conventions · tests incl. RBAC · responsive/accessible UI · docs updated · peer-reviewed.
- **Contract-first:** UI against MSW mocks until the real endpoint merges.
- **Rituals:** daily stand-up · Monday planning · Friday demo + integration run + retro.

---

## 4. Phase Overview

| Phase | Week | Theme | M1 | M2 | M3 |
|---|---|---|---|---|---|
| **0** | 1 | Foundations | Repo, Docker, CI, component library | Express skeleton, logging, test harness, app shell | Layouts, mocks, charts, `users` & token models |
| **1** | 2 | Core entities | Subjects, Courses, audit log service, staging env | Enrollments, job scaffolding | Auth + admin approval |
| **2** | 3 | Profiles, authoring, content base | Uploads (first), Competency, Library start | Questionnaires + Questions | Profiles, security middleware polish |
| **3** | 4 | Content & attempting | Library, Announcements, Homepage, audit viewer | Attempts + grading, Sentry | Notifications + email |
| **4** | 5–6 | Insights & quality | Feedback, moderation, platform security | Monitoring, jobs, Certificates, input/data security | Analytics, reports, AuthN/Z hardening |
| **5** | 7 | Integration & polish | Own tests, a11y, perf | Own tests, a11y, perf | Own tests, a11y, perf |
| **6** | 8 | Launch | Production deploy, load test, OpenAPI | Observability verification, migrations/seed, UAT docs | Playwright E2E, security sign-off |

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  title Capacity Connect — 8 week plan (balanced)
  axisFormat  W%W
  section Phase 0
  Foundations                :p0, 2027-01-04, 7d
  section Phase 1
  Courses / Enrollments / Auth :p1, after p0, 7d
  section Phase 2
  Uploads+Competency / Questionnaires / Profiles :p2, after p1, 7d
  section Phase 3
  Library / Attempts / Notifications :p3, after p2, 7d
  section Phase 4
  Feedback / Monitoring+Certs / Analytics :p4, after p3, 14d
  section Phase 5
  Integration & Polish       :p5, after p4, 7d
  section Phase 6
  Launch                     :p6, after p5, 7d
```

---

## 5. Phase-wise Task Allocation

### PHASE 0 — Foundations (Week 1)

| Member | Backend / platform tasks | Frontend tasks |
|---|---|---|
| **M1** | • Monorepo, ESLint/Prettier, Husky, commitlint<br>• `docker-compose` (api, mongo replica set, redis), `.env.example`<br>• GitHub Actions CI (lint, test, build) + branch protection<br>• Models: `Subject`, `Course`, `Competency`, `LibraryItem`, `Announcement`, `Feedback`, `AuditLog`<br>• Soft-delete + `toJSON` plugins, subject seed | • Tailwind theme/design tokens<br>• Component library (Button, Input, Select, Modal, Table, Card, Badge, Toast, Pagination, Skeleton, FileUpload, EmptyState) + demo page |
| **M2** | • Express skeleton: config, `ApiError`, `ApiResponse`, `asyncHandler`, central error handler, `validate` middleware, rate limiter, Helmet, CORS<br>• Winston/Morgan structured logs, request ID, `/health`, `/ready`<br>• Test harness (Jest, Supertest, memory-server, factories)<br>• Job scaffolding (BullMQ + Redis connection)<br>• Models: `Enrollment`, `Questionnaire`, `Question`, `Attempt`, `Certificate`, `Counter`<br>• Test-mode `authenticate` bypass stub (shared) | • Vite + React + Router + TanStack Query + Redux Toolkit<br>• Axios client + refresh interceptor, `ProtectedRoute`, role route map |
| **M3** | • Models: `User`, `Profile`, `RefreshToken`, `PasswordResetToken`, `Notification`<br>• Seed admin<br>• `authenticate` / `authorize` real skeleton and JWT utilities (ready for Phase 1)<br>• Commit stub signatures for cross-domain services | • `PublicLayout`, `DashboardLayout` (role sidebars, mobile drawer)<br>• MSW mock server from `API.md`<br>• Chart wrappers, form helpers (RHF + Zod), a11y baseline |

**Exit:** `docker compose up` works; CI green; protected dummy route; component demo page; all stubs committed.

---

### PHASE 1 — Core Entities (Week 2)

| Member | Backend / platform tasks | Frontend tasks |
|---|---|---|
| **M1** | • `/subjects` CRUD<br>• `/courses` CRUD: slug, status workflow, trainer assignment, date/capacity validation, catalog filters/search/pagination<br>• **Audit log service** (`auditService.log`) + `GET /admin/audit-logs`<br>• Set up **staging environment** (first deploy of skeleton via CI/CD)<br>• Tests for courses and audit service | • Admin Subjects manager<br>• Admin Course create/edit form (trainer picker), publish/archive<br>• Public course catalog and detail |
| **M2** | • Enrollments: enroll/drop (transaction + `enrolledCount`), my enrollments, participants, admin list<br>• Rules: published only, capacity, no duplicates<br>• `PATCH /enrollments/:id/progress`<br>• Rate-limit profiles for auth/upload routes<br>• Tests for enrollment rules | • Enroll/drop on course detail<br>• Trainee "My Learning" dashboard<br>• Trainer/admin participants list |
| **M3** | • `/auth`: register, login, refresh (rotation + reuse detection), logout, me, forgot/reset, change password<br>• Lockout/throttling, bcrypt, Redis token blacklist<br>• Account-status gate (`ACCOUNT_PENDING/REJECTED/SUSPENDED`)<br>• `/admin/users`: list/filter, pending, approve, reject, role, status, bulk-approve, soft delete (calls `auditService.log`)<br>• Approve/reject emails (Nodemailer)<br>• Auth + RBAC integration tests | • Login, Signup (role request), Forgot/Reset, Pending notice, Change password<br>• Session persistence, role redirect<br>• Admin: Pending approvals, Users table |

**Exit:** signup → pending → approve → login; admin creates subject + course; trainee enrolls; admin actions appear in the audit log.

---

### PHASE 2 — Profiles, Authoring & Content Base (Week 3)

| Member | Backend / platform tasks | Frontend tasks |
|---|---|---|
| **M1** | • **`/uploads/presign` first (day 1)**: MIME/size validation, storage service (S3/Cloudinary), signed-URL config<br>• `/competency` CRUD, `match` (weighted scoring), `matrix` (gap detection)<br>• Suggest trainers in course creation<br>• Start Library APIs (create/list)<br>• Tests for scoring and matrix | • `FileUpload` flow with presign + progress (shared with profiles)<br>• Trainer competency editor<br>• Admin "who can train X?" + matrix heatmap<br>• Trainer suggestions panel in Course form |
| **M2** | • Questionnaires CRUD (window, duration, marks, attempts, shuffle), publish/close/duplicate<br>• Questions CRUD, reorder, `totalMarks`/`questionCount` recompute<br>• Validation (2–6 options, ≥ 1 correct), `select:false` answer keys, **NoSQL-injection sanitizing**, rich-text sanitizing<br>• Ownership via `courseService.getTrainers`<br>• Tests for validation and ownership | • **Questionnaire builder:** details form, question editor, drag-reorder, preview, publish<br>• Trainer questionnaire list with status badges |
| **M3** | • Profile APIs: get/update own, sub-resources (qualifications, experience, skills, certificates), public profile with visibility rules<br>• Profile completeness hook<br>• Upload-abuse checks on profile files (type/size, ownership of file keys)<br>• CSRF protection on refresh endpoint<br>• Profile permission tests | • Profile builder (tabs/stepper) with completeness bar<br>• Public trainer profile (shows competencies)<br>• Session-expiry handling UX |

**Exit:** trainee builds profile; trainer authors a full MCQ set; admin finds matched trainers.

---

### PHASE 3 — Content & Attempting (Week 4)

| Member | Backend / platform tasks | Frontend tasks |
|---|---|---|
| **M1** | • Library complete: list/search/filter, detail, update, delete, mine, signed download, counters, visibility (uses `isEnrolled`)<br>• Resource completion → `markResourceComplete`<br>• Announcements: CRUD, pin/schedule/expiry, publisher job, public `GET /home`<br>• Wire `auditService.log` into course/announcement/library actions | • Library upload form, grid/list, filters, my uploads<br>• Resource viewer (video, PDF/PPT), mark complete<br>• **Homepage:** hero, pinned announcements, achievements, new content, featured courses, stats<br>• Admin Announcements manager<br>• **Audit log viewer** (filters) |
| **M2** | • Attempts: start (enrollment, window, limit checks), delivery without answers, autosave<br>• Submit + grading (single/multi, negative marks), result payload per `showAnswersAfter`<br>• Deadline/time enforcement (server clock)<br>• **Sentry** integration, error alerting, log correlation<br>• Grading and window unit tests | • Trainee Assessment list (deadline badges)<br>• **Attempt screen:** server-synced timer, navigator, autosave indicator, confirm submit, auto-submit<br>• Result page |
| **M3** | • Notifications: `notify` service, list/read/read-all endpoints, TTL index<br>• Email templates (welcome, approved, rejected, reset, assessment, deadline) + queue<br>• Hook notifications into enrollment, approvals, new content, assessments<br>• Review of RBAC middleware coverage with each owner | • Notification bell + page with unread badge<br>• Account settings polish |

**Exit:** content uploaded and viewed; announcement on homepage; timed attempt completed; errors visible in Sentry; notifications delivered.

---

### PHASE 4 — Insights & Quality (Weeks 5–6)

#### Sprint 4A (Week 5)

| Member | Backend / platform tasks | Frontend tasks |
|---|---|---|
| **M1** | • Feedback: create/edit (7-day window), anonymous handling, list/summary, `avgRating` recompute (uses `isEnrolled`)<br>• Moderation hooks: hide/remove library items and feedback<br>• **Backups + restore drill** on staging<br>• Tests for aggregation correctness | • Feedback widget (rating, comment, anonymous toggle)<br>• Trainer feedback summary<br>• Admin moderation list |
| **M2** | • Trainer monitoring: dashboard summary, participation, performance (avg, median, pass rate, distribution, per-question difficulty), trainee-wise results<br>• Jobs: `autoCloseQuestionnaires`, auto-submit expired attempts<br>• Edge-case tests (concurrent submits, clock skew, late grace) | • **Trainer dashboard:** participation chart, histogram, difficulty table, trainee results<br>• Trainee "My Results" history |
| **M3** | • Admin analytics: overview, enrollments series, assessments, participation, feedback, certifications (aggregations + indexes)<br>• Redis caching, nightly snapshot job<br>• Reports export (CSV/PDF) | • **Admin dashboard:** KPI cards, charts, date-range filter, export buttons |

#### Sprint 4B (Week 6)

| Member | Backend / platform tasks | Frontend tasks |
|---|---|---|
| **M1** | • **Platform security:** `npm audit` + image scan in CI, secrets management, headers/CSP, TLS config, DB privileges<br>• "New content" suggestion hook on upload (ADM-6, P2)<br>• Featured content/courses flag | • Homepage featured sections; admin toggles<br>• Competency suggestions polish in Course form |
| **M2** | • **Certificates:** completion criteria, number generator, PDF job, storage, signed download, public verify, notification<br>• CSV import for questions, CSV export for results<br>• Deadline reminder job (24h/1h)<br>• **Data security pass:** validation coverage audit across all routes, rate-limit tuning, answer-key leak test | • My Certificates list/download, verification page, completion banner<br>• CSV import dialog + error report |
| **M3** | • **AuthN/AuthZ hardening:** token rotation edge cases, lockout tuning, CSRF verification<br>• RBAC regression suite — aggregates each owner's endpoint tests into one run<br>• Ensure every admin action is audit-logged (with M1) | • Lockout messages, password strength meter<br>• Admin dashboard polish |

**Exit:** dashboards with real data; feedback aggregates; certificates auto-issue; jobs reliable; security items each closed by their owner.

---

### PHASE 5 — Integration & Polish (Week 7)

| Member | Backend / platform tasks | Frontend tasks |
|---|---|---|
| **M1** | • Integration tests: subject/course/competency/library/announcement/feedback/audit flows<br>• CI performance (caching), staging rehearsal of full deploy + rollback<br>• P2: course recommendations from profile skills (CMP-4) if time | • a11y (WCAG 2.1 AA) + responsive pass on owned screens<br>• Code-splitting, lazy images, homepage SEO |
| **M2** | • Integration tests: enrollment/questionnaire/attempt/monitoring/certificate flows<br>• Index tuning on `attempts`, `questions`; counter reconciliation (`enrolledCount`, `avgRating`)<br>• Log/alert tuning in Sentry (noise reduction) | • a11y + responsive pass (attempt screen on mobile)<br>• UX copy review, 404/500 pages |
| **M3** | • Integration tests: auth/admin/profile/notification/analytics flows<br>• Analytics aggregation performance tuning<br>• P1: email verification (AUTH-8) | • a11y + responsive pass on owned screens<br>• Session/error UX |

**Joint:** Friday bug bash with admin/trainer/trainee accounts; cross-review of each other's domain.

---

### PHASE 6 — Launch (Week 8)

| Member | Tasks |
|---|---|
| **M1** | • Production deployment (Docker images, Nginx + TLS, env configs, CI/CD to production), rollback plan<br>• Load test (k6/Artillery: 500 concurrent users, p95 < 500 ms) and index fixes<br>• OpenAPI/Swagger generated and checked against `API.md` |
| **M2** | • Observability verification in production (logs, Sentry alerts, health checks, uptime)<br>• Migration scripts (`migrate-mongo`) finalization; UAT + production seed data; data-integrity checks<br>• User guide / help pages, Lighthouse run (target ≥ 90) |
| **M3** | • Playwright E2E for the full journey (signup → approval → enroll → learn → attempt → feedback → certificate)<br>• Final RBAC regression + security sign-off checklist (collecting each owner's items from Sec. 1.2)<br>• UAT coordination with sample users and feedback triage |

**Joint:** final documentation sync, demo preparation, `v1.0` tag.

**Exit:** all P0 verified; E2E green; no critical/high security issues; deployed; demo-ready.

---

## 6. Dependencies & Critical Path

```mermaid
flowchart LR
  P0[Phase 0] --> P1[Phase 1: Courses / Enrollment / Auth]
  P1 --> P2[Phase 2: Uploads+Competency / Questionnaires / Profiles]
  P2 --> P3[Phase 3: Library / Attempts / Notifications]
  P3 --> P4[Phase 4: Feedback / Monitoring+Certs / Analytics]
  P4 --> P5[Phase 5: Integration & Polish]
  P5 --> P6[Phase 6: Launch]
```

**Critical path:** Express skeleton (M2) → Auth (M3) → Courses (M1) → Enrollment (M2) → Questionnaires (M2) → Attempts (M2) → Certificates (M2).

| Dependency | Needed by | Mitigation |
|---|---|---|
| Express skeleton & `validate` (M2) | Every route from Phase 1 | M2 finishes it in Days 1–3 of Phase 0; others write models meanwhile |
| `authenticate` / `authorize` (M3) | All protected routes | Test-mode bypass in Phase 0; real by mid-week 2 |
| `auditService` (M1) | Admin actions (M3, Phase 1) | No-op stub in Phase 0; real service in Phase 1 week start |
| `uploadService.presign` (M1) | Library (M1), Profiles (M3) | M1 delivers on **day 1 of Phase 2** |
| `courseService` (M1) | Enrollments, questionnaire ownership (M2) | M2 reads `Course` model until M1 merges |
| `isEnrolled` (M2) | Library, feedback (M1) | Delivered Week 2, before Week 3–4 usage |
| `notify` (M3) | Attempts/reminders (M2), announcements (M1) | No-op stub until Phase 3 |

**Backup pairs (for the critical path):** M1 pairs on attempt tests in 4A; M3 pairs on the certificate PDF job in 4B; M2 pairs with M3 on auth edge cases in Phase 1.

---

## 7. Risks & Contingency

| Risk | Likelihood | Contingency |
|---|---|---|
| Express skeleton (M2) late and blocks others | Medium | M1 pairs for Day 2 of Phase 0; others code against the shared interface stubs |
| M2 overloaded on critical path | Medium | CSV import (P1) is the first cut; M1/M3 backup pairs |
| Presign delayed blocks library/profile files | Low | M1 does it first in Phase 2; external-URL mode as fallback |
| Security items missed because ownership is spread out | Medium | Section 1.2 checklist is a Phase 6 sign-off gate; M3 collects evidence |
| Deployment issues late | Medium | Staging deployed in Phase 1; rehearsals in Phases 4A and 5 |
| Cross-domain integration surprises | Medium | Interfaces fixed in Phase 0; Friday integration run |

---

## 8. Weekly Checklist

- [ ] Sprint goals agreed (Mon); each task has requirement ID, owner, reviewer
- [ ] PRs merged to `develop` by Thursday
- [ ] Friday: integration run, demo, retro, bug triage (rotating owner)
- [ ] `API.md` / `Model.md` match code for each domain
- [ ] Cross-domain interface changes announced
- [ ] Security checklist items updated by their owners
- [ ] Next-week blockers identified
