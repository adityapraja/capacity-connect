# Agent.md — Instructions for AI Coding Agents (Capacity Connect)

This file tells any AI coding agent (Claude Code, Copilot, Cursor, etc.) how to work in this repository. **Read it fully before writing code.** When this file conflicts with a guess, this file wins; when it conflicts with `API.md`, `Model.md`, `PRD.md`, or `Architecture.md`, those documents win.

---

## 1. Project in One Paragraph

**Capacity Connect** is a MERN-stack Learning Management Portal with a Next.js 15 App Router frontend for organizational training. Three roles: **Trainee**, **Trainer**, **Admin**. Trainees build profiles, enroll in courses, use learning resources, take timed subject-wise MCQ assessments, give feedback, and earn certificates. Trainers manage their profile, create questionnaires with deadlines, monitor participation and performance, and upload to a Trainer Library. Admins approve users, manage roles/courses, view dashboards, publish homepage announcements, and use competency mapping to find trainers for subjects.

## 2. Sources of Truth (read before coding)

| Question | Read |
|---|---|
| What should the feature do? Acceptance criteria? | `PRD.md` (requirement IDs like `AUTH-2`, `TRR-2`) |
| How is the system structured? Security, jobs, deployment? | `Architecture.md` |
| Endpoint paths, request/response shapes, error codes, conventions | `API.md` |
| Collections, fields, indexes, relationships, integrity rules | `Model.md` |
| Who owns which module, phase order, cross-module interfaces | `TEAM_PLAN_BALANCED.md` |

**Rules**
1. Never invent endpoints, fields, enums, or error codes. If something is missing, **propose the change in the relevant doc in the same PR** and mention it in your summary.
2. If requirements are ambiguous, make the smallest reasonable assumption, state it, and continue; do not block on questions unless the choice is irreversible (e.g., a destructive migration).
3. Cite the requirement ID in commits/PR text (e.g., `feat(attempts): enforce deadline (TRN-6)`).

---

## 3. Tech Stack

| Layer | Stack |
|---|---|
| Frontend (`client/`) | Next.js 15 (App Router), React 18, `next/navigation`, TanStack Query (server state), Redux Toolkit (auth/UI state), Tailwind CSS, React Hook Form + Zod, Recharts (lazy `next/dynamic` w/ `ssr: false`), Axios |
| Backend (`server/`) | Node.js 20, Express 4, Mongoose 8, Zod (validation), JWT, scrypt/bcrypt, Multer/presigned uploads, Helmet, cors, express-rate-limit, express-mongo-sanitize, Winston + Morgan |
| Data | MongoDB (replica set, needed for transactions), Redis (token blacklist, queues, caching) |
| Jobs | BullMQ (or `node-cron` for simple schedules) |
| Storage | S3 / Cloudinary through `uploadService` only |
| Tests | Jest + Supertest + mongodb-memory-server (API), Vitest + React Testing Library + MSW (UI), Playwright (E2E) |
| Language | **JavaScript (ES modules)** unless the repo already uses TypeScript; follow whatever the repo uses and do not mix |

## 4. Repository Layout

```
capacity-connect/
├── client/
│   ├── src/
│   │   ├── app/               # Next.js App Router segments & route groups
│   │   ├── components/        # shared UI + dynamic chart wrappers
│   │   ├── features/<module>/ # components, hooks, api helpers, client screens, tests
│   │   ├── layouts/           # AppShell, RoleGuard, ErrorBoundary
│   │   ├── lib/ · store/ · services/ · hooks/ · utils/
│   │   └── middleware.js      # Edge RBAC hint-cookie redirects
│   ├── next.config.mjs
│   └── Dockerfile
├── client-legacy/             # Archived Vite SPA (kept for 1-release rollback)
├── server/src/
│   ├── config/  middlewares/  utils/  jobs/  seeds/  constants/
│   └── modules/<module>/{<module>.routes.js, .controller.js, .service.js, .model.js, .validation.js, .test.js}
├── server/tests/        # cross-module integration tests
├── server/migrations/   # migrate-mongo
├── docker-compose.yml   # api, mongo (replica set), redis, web
└── docs/*.md            # project docs
```

- One folder per module under `modules/` and `features/`. **Do not create cross-module imports of internals**; import only the module's exported service or model through its `index.js`.
- Shared helpers go in `utils/` or `components/`, only after a second module needs them.

## 5. Commands

> Scripts are defined in root `package.json`. Run them via workspaces rather than ad-hoc commands.

```bash
# from repo root
docker compose up -d                 # mongo (replica set) + redis + api + web
npm run dev:server                   # API on :5000
npm run dev:client                   # Next.js dev server on :3000
npm run build                        # Production Next.js build
npm run lint                         # ESLint + Prettier check (client & server)
npm test --workspace=server          # Jest + Supertest
npm test --workspace=client          # Vitest
npm run seed                         # admin, subjects (+ demo data in dev)
npm run test:e2e                     # Playwright
```

**Before declaring a task done:** lint passes, tests for your change pass, the app builds/starts, and you have exercised the endpoint or screen at least once.

---

## 6. Backend Rules

### 6.1 Layering (strict)

```
route → [authenticate, authorize, validate] → controller → service → model
```
- **Routes:** wire middleware + controller only.
- **Controllers:** read `req`, call one service function, return via `ApiResponse`. No business logic, no direct model calls.
- **Services:** all business rules, transactions, cross-module calls. Throw `ApiError`.
- **Models:** schema, indexes, hooks. No business rules.

### 6.2 Conventions (from `API.md`)
- Base path `/api/v1`; plural kebab-case resources; camelCase JSON fields; ISO-8601 UTC dates.
- Success envelope `{ success, message?, data, meta? }`; error envelope `{ success:false, error:{ code, message, details?, requestId } }`.
- Lists: `page` (default 1), `limit` (default 20, max 100), `sort=-createdAt`, filters by field name, `q` for search.
- Use only the error codes in `API.md` §5/§11. Add new codes to the doc when needed.
- Never return `_id` or `__v` (the `toJSON` plugin maps to `id`). Never return `passwordHash`, token hashes, or `correctOptionIds` to trainees.

```js
// template: route
router.post('/',
  authenticate, authorize('admin'),
  validate(createCourseSchema),
  asyncHandler(courseController.create));

// template: controller
export const create = async (req, res) => {
  const course = await courseService.create(req.body, req.user);
  return ApiResponse.created(res, course, 'Course created successfully');
};

// template: service
export const create = async (dto, actor) => {
  if (dto.endDate < dto.startDate) throw new ApiError(422, 'VALIDATION_ERROR', 'endDate must be after startDate');
  const course = await Course.create({ ...dto, createdBy: actor.id });
  await auditService.log({ actor: actor.id, action: 'course.create', entityType: 'course', entityId: course.id });
  return course;
};
```

### 6.3 Validation
- Every route validates `params`, `query`, and `body` with a Zod schema in `<module>.validation.js`.
- Reject or strip unknown keys. Trim strings, lowercase emails.
- Never pass `req.body` or `req.query` directly into a Mongoose query; build the filter from validated, whitelisted fields.

### 6.4 Auth and RBAC
- Every non-public route uses `authenticate` then `authorize(...roles)`.
- **Ownership is checked in the service layer** (e.g., a trainer can edit only their own questionnaire, library item, or competency). Return `403 FORBIDDEN`.
- Only `approved` users may authenticate; pending/rejected/suspended map to `ACCOUNT_PENDING | ACCOUNT_REJECTED | ACCOUNT_SUSPENDED`.
- Access token 15 min (Bearer); refresh token 7 days in an `httpOnly; Secure; SameSite=Strict` cookie, rotated on use, stored hashed; non-sensitive `cc_auth`/`cc_role` hint cookies allow Edge middleware redirects.

### 6.5 Database
- Follow `Model.md` exactly: field names, enums, indexes, unique constraints, `select: false` fields.
- Use `select('+correctOptionIds')` **only** in trainer/admin paths or grading code.
- Soft delete where `Model.md` says so; default queries must exclude `isDeleted: true`.
- Use **transactions** (`session.withTransaction`) for multi-document invariants (e.g., enroll + `enrolledCount`).
- Use atomic updates (`$inc`) for counters. Denormalized fields must be updated by their documented trigger (`Model.md` §7).
- New index or field → update `Model.md` and add a migration if data already exists.

### 6.6 Business rules that must never regress
1. **Deadlines and time limits are enforced server-side** using server time. Never trust client timestamps.
2. Question payloads sent to trainees **must not contain** correct answers or explanations before submission.
3. An attempt requires: enrolled trainee, `opensAt ≤ now ≤ deadline`, `attemptNo ≤ maxAttempts`.
4. Trainers modify only their own questionnaires, questions, and library items; admins can modify any.
5. Feedback only after enrollment; one feedback per trainee per target.
6. Users cannot log in until approved; role changes revoke refresh tokens and are audit-logged.
7. Certificates are issued only for `completed` enrollments that meet pass criteria.
8. Every admin action writes an audit log entry through `auditService.log`.

### 6.7 Security checklist for every change
- [ ] Route has `authenticate` + `authorize` + `validate`
- [ ] Ownership check in service for non-admin writes
- [ ] No raw user input in queries; `express-mongo-sanitize` active
- [ ] Rich text sanitized (`sanitize-html`/DOMPurify) before storage
- [ ] No secrets, tokens, passwords, or PII in logs or responses
- [ ] File uploads: whitelist MIME + extension + size; use presigned URLs; private bucket
- [ ] Rate limit applied to auth/upload routes
- [ ] New error paths return the standard envelope (no stack traces in production)

### 6.8 Files and uploads
Use `uploadService.presign()` and `storageService`; never write binaries to MongoDB or to the server disk in production. Store `{ url, key, mimeType, sizeBytes }`. Downloads return short-lived signed URLs.

### 6.9 Background jobs
Jobs live in `server/src/jobs/`, are idempotent, log start/finish with counts, and never run business logic that is not also callable from a service (so it is testable). Required jobs: auto-close questionnaires, auto-submit expired attempts, deadline reminders, announcement publisher, counter reconciliation, certificate generation.

---

## 7. Frontend Rules (Next.js App Router)

- **Structure:** App Router segments in `client/src/app/`; domain modules in `client/src/features/<module>/{components,hooks,api.js}`; shared UI in `client/src/components/`.
- **Server vs Client Components:** Default to Server Components; add `'use client'` only where hooks, event handlers, browser APIs, Redux, or TanStack Query are used. Never import server-only fetchers (`lib/serverApi.js`) into client components.
- **Navigation & Routing:** Use `next/link`, `next/navigation` (`useRouter`, `usePathname`, `useSearchParams`), and `middleware.js` + `<RoleGuard roles={[...]}>`. Validate `next` redirect targets (same-origin `/path` only, never `//`). UI hiding is a convenience only; the server is the authority.
- **Data fetching:** Public SSR/ISR pages read public API endpoints via `serverGet`; authenticated pages use TanStack Query (`staleTime: 0` for timed attempts) via the shared same-origin `/api/v1` Axios instance. Redux only for auth session and global UI state.
- **API client:** single Axios instance; attaches access token from Redux memory; on `401 TOKEN_EXPIRED` calls `/auth/refresh` once (single-flight mutex), retries, otherwise logs out. Never store tokens in `localStorage`.
- **Forms:** React Hook Form + Zod, mirroring server schemas; show server `error.details` per field.
- **UX states:** every data view has loading (`loading.jsx` / skeleton), empty, and error (`error.jsx` / inline alert) states.
- **Hydration & Bundle Safety:** No `window`/`document`/`Date.now()`/`Math.random()` during SSR render; lazy-load heavy visualization libraries (`Recharts`) via `next/dynamic(..., { ssr: false })`.
- **Responsive & Accessibility (WCAG 2.1 AA):** mobile-first Tailwind (360px/768px/1280px), semantic HTML (`<main>`, `<h1>`), labels for inputs, visible focus, keyboard-operable modals/menus, color contrast ≥ 4.5:1, `aria-live` for toasts and timers.
- **Assessment screen:** timer is derived from the server's `expiresAt`, not a local countdown start; autosave on answer change (debounced); warn before leaving; auto-submit on expiry.
- **Mocks:** MSW handlers matching `API.md` exactly.
- **Security:** never render unsanitized HTML; no secrets in `NEXT_PUBLIC_*` (public only); keep `INTERNAL_API_URL` server-only.

---

## 8. Module Ownership and Interfaces

Ownership (from `TEAM_PLAN_BALANCED.md`); stay within your assigned module unless the task says otherwise.

| Owner | Modules |
|---|---|
| **M1** | Subjects, Courses, Competency, Trainer Library, Announcements/Homepage, Feedback, Audit logs, Uploads, CI/CD & deployment |
| **M2** | Enrollments, Questionnaires, Questions, Attempts, Trainer monitoring, Certificates, Jobs, Express skeleton/middleware, Observability, Test harness |
| **M3** | Auth, Admin users, Profiles, Notifications/email, Admin analytics & reports, Security coordination, E2E |

Cross-module calls go **only** through these service interfaces:

| Interface | Provider |
|---|---|
| `authenticate`, `authorize(roles)`, `notificationService.notify(userId, payload)` | M3 |
| `validate`, `ApiError`, `ApiResponse`, `asyncHandler`, `errorHandler`, `logger` | M2 |
| `auditService.log(...)`, `uploadService.presign(...)` | M1 |
| `enrollmentService.isEnrolled`, `markResourceComplete` | M2 |
| `courseService.getById`, `getTrainers` | M1 |
| `competencyService.suggestTrainers`, `getForTrainer` | M1 |

Do not reach into another module's model directly except for **read-only analytics aggregations** (M3).

---

## 9. Testing Requirements

| Change | Required tests |
|---|---|
| New endpoint | Supertest: success, validation error, unauthenticated (401), wrong role (403), ownership violation (403), not found (404) |
| Business rule | Unit test on the service function (grading, scoring, deadline window, completion criteria) |
| Bug fix | A regression test that fails before the fix |
| UI feature | RTL/Vitest test for main interaction + states; Playwright for core journeys/RBAC |
| Security-sensitive | Test that sensitive fields are absent from responses (e.g., no `correctOptionIds` for trainees) |

Test data comes from factories in `server/tests/factories`. Tests must be deterministic (fake timers for deadlines, no real network/email/storage; mock `uploadService` and mail).

## 10. Git and PR Rules

- Branch: `feature/<module>-<short-desc>` from `develop`. Never push to `main`.
- Commits: Conventional Commits (`feat`, `fix`, `docs`, `test`, `refactor`, `chore`), scoped by module.
- PRs: small (< ~400 lines), include requirement ID, summary of what/why, test evidence, and any doc changes (`API.md`/`Model.md`).
- Do not commit: `.env`, secrets, build output, `.next`, `node_modules`, uploaded files.
- Do not change unrelated files or reformat whole files.

## 11. Definition of Done (checklist for every task)

- [ ] Meets acceptance criteria in `PRD.md` for the requirement ID
- [ ] Matches `API.md` (paths, shapes, codes) and `Model.md` (fields, indexes)
- [ ] Validation, RBAC, and ownership implemented
- [ ] Tests written and passing; lint clean
- [ ] UI: loading/empty/error states, responsive, keyboard accessible
- [ ] No sensitive data leaked; no secrets in code or logs
- [ ] Docs updated if any contract changed
- [ ] Short summary written: what changed, assumptions, follow-ups

---

## 12. How to Work (agent workflow)

1. **Understand:** identify the requirement ID, read the relevant sections of `PRD.md`, `API.md`, `Model.md`.
2. **Plan briefly:** list files to create/change; confirm the module boundary and interfaces involved.
3. **Implement bottom-up:** model → validation → service → controller/route → tests → UI.
4. **Verify:** run lint and tests; manually exercise the flow (curl/Postman or the UI).
5. **Report:** summarize changes, list assumptions, note any doc updates and open questions.

**Do**
- Prefer small, reviewable changes; follow existing patterns in the repo.
- Reuse shared utilities and components before adding new ones.
- Keep functions small and named for intent; add comments only for non-obvious rules (e.g., why server time is used).

**Do not**
- Add new dependencies without need; if you must, state why and check license/maintenance.
- Disable lint rules, skip tests, or comment out failing tests to pass CI.
- Bypass `authorize`/ownership checks "temporarily".
- Return stack traces, internal IDs of other tenants, or PII in errors.
- Store tokens in `localStorage`, or secrets in the repo.
- Create endpoints that differ from `API.md` without updating it.
- Hard-delete users, courses, questionnaires with attempts, or audit logs.
- Perform destructive database operations or run migrations against shared/prod environments.

---

## 13. Environment Variables

Never hard-code; read through `config/env.js` (validated with Zod at startup; fail fast on missing values).

```
# server
NODE_ENV  PORT  MONGO_URI  REDIS_URL
JWT_ACCESS_SECRET  JWT_REFRESH_SECRET  ACCESS_TOKEN_TTL=15m  REFRESH_TOKEN_TTL=7d
CLIENT_URL  WEB_URL  COOKIE_DOMAIN
S3_BUCKET  S3_REGION  S3_ACCESS_KEY  S3_SECRET_KEY        # or CLOUDINARY_*
SMTP_HOST  SMTP_PORT  SMTP_USER  SMTP_PASS  MAIL_FROM
SENTRY_DSN
SEED_ADMIN_EMAIL  SEED_ADMIN_PASSWORD

# client (Next.js)
INTERNAL_API_URL=http://localhost:5000
NEXT_PUBLIC_APP_NAME="Capacity Connect"
```

Provide `.env.example` with placeholders only.

---

## 14. Common Task Recipes

### Add a new endpoint
1. Confirm it exists in `API.md` (or add it there first).
2. Add Zod schema → service function (with rules and audit log if admin action) → controller → route with `authenticate/authorize/validate`.
3. Add Supertest cases (success, 401, 403, 404, 422, ownership).
4. Add MSW handler and a TanStack Query hook for the UI.

### Add a field to a collection
1. Update `Model.md` (type, required, index).
2. Update the Mongoose schema and validation schemas.
3. Add a `migrate-mongo` migration only if existing data needs backfill; code must tolerate missing values.
4. Update serializers/tests so sensitive fields remain hidden.

### Build the assessment attempt flow (high-risk)
- Start: validate enrollment, window, attempt limit; set `startedAt` and `expiresAt = min(startedAt + duration, deadline)`.
- Deliver questions via a serializer that **omits** `correctOptionIds` and `explanation`.
- Autosave: reject if `now > expiresAt`.
- Submit: grade server-side (single/multi, negative marks), store `score`, `percentage`, `passed`; show answers only per `showAnswersAfter`.
- Job: auto-submit `in_progress` attempts past `expiresAt`.
- Tests: late submit, duplicate submit, attempt limit, unenrolled user, answer-key leak.

### Competency match
Score = `0.5·proficiency/5 + 0.2·min(years,10)/10 + 0.2·avgTrainerRating/5 + 0.1·verified`; only `approved`, non-deleted trainers; return top N sorted by score.

---

## 15. Glossary

**Questionnaire** – set of MCQs for a subject/course with open date and deadline. **Attempt** – a trainee's timed submission to a questionnaire. **Trainer Library** – shared lectures, slides, materials. **Competency** – a trainer's verified proficiency in a subject. **Enrollment** – a trainee's membership in a course, with progress. **Announcement** – homepage item: notification, announcement, achievement, or new content.

---

## 16. When Unsure

Prefer the safer option: stricter validation, narrower permissions, fewer fields returned, server-side enforcement. Leave a clear note in the PR summary describing the decision so a human can confirm.
