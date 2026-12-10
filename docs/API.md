# API.md — Capacity Connect API Standards & Contract

Defines conventions every endpoint **must** follow, plus the endpoint catalog.
Stack: Node.js + Express + MongoDB · Style: REST over HTTPS, JSON.

---

## 1. Base URL & Versioning

```
Production : https://api.<domain>/api/v1
Local      : http://localhost:5000/api/v1
```

- Version in the URL path (`/api/v1`). Breaking changes → `/api/v2`; non-breaking additions stay in `v1`.
- Probes (unversioned, no auth):
  - `GET /health` → `200` `{ success: true, data: { status: 'ok', service, uptime, timestamp } }` (liveness)
  - `GET /ready` → `200` (or `503` `{ success: false, data: { status: 'not_ready', mongo, redis, metrics: { window5m, alerts } } }` when MongoDB or Redis readiness fails)

## 2. General Conventions

| Topic | Rule |
|---|---|
| Format | `Content-Type: application/json; charset=utf-8` (uploads use `multipart/form-data`) |
| URLs | lowercase, plural nouns, kebab-case: `/library-items`, not `/getLibraryItem` |
| Hierarchy | max 2 levels: `/courses/:courseId/enrollments` |
| Fields | `camelCase` in JSON |
| IDs | MongoDB ObjectId as 24-char hex string, exposed as `id` (not `_id`) |
| Dates | ISO 8601 UTC: `2026-12-31T17:00:00.000Z` |
| Booleans/Enums | real booleans; enums are lowercase snake_case (`in_progress`) |
| Null handling | omit absent optional fields; use `null` only to explicitly clear a value |
| Actions | non-CRUD actions are sub-resources with verbs via `POST`/`PATCH`: `POST /attempts/:id/submit`, `PATCH /admin/users/:id/approve` |
| Idempotency | `GET`, `PUT`, `DELETE` idempotent; `POST` creating payments-like side effects may accept `Idempotency-Key` header |
| Internal headers | `X-Request-Id` (generated if missing, echoed in response & logs) |

### HTTP method semantics

| Method | Use | Success code |
|---|---|---|
| GET | read | 200 |
| POST | create / action | 201 (create), 200 (action) |
| PUT | full replace | 200 |
| PATCH | partial update | 200 |
| DELETE | remove (soft delete where stated) | 200 with message, or 204 |

## 3. Authentication & Authorization

- **Access token:** JWT, 15 min, sent as `Authorization: Bearer <token>`.
- **Refresh token:** 7 days, `httpOnly; Secure; SameSite=Strict` cookie `refreshToken`, rotated at each `/auth/refresh`.
- JWT payload: `{ sub, role, status, jti, iat, exp }`.
- Authorization column in the catalog uses: `Public`, `Auth` (any logged-in approved user), or role list: `Trainee`, `Trainer`, `Admin`.
- Ownership rules (e.g., trainer edits only own questionnaire) are enforced in services and return `403 FORBIDDEN`.

## 4. Response Envelope

### Success (single)
```json
{
  "success": true,
  "message": "Course created successfully",
  "data": { "id": "665f1c...", "title": "Data Analytics 101" }
}
```

### Success (list, paginated)
```json
{
  "success": true,
  "data": [ { "id": "..." } ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 134,
    "totalPages": 7,
    "hasNext": true,
    "hasPrev": false
  }
}
```

### Error
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "email", "message": "Must be a valid email" }
    ],
    "requestId": "b1a2c3d4"
  }
}
```

- `message` is human-readable and safe to show; `code` is stable and machine-readable.
- Stack traces are **never** returned in production.

## 5. Status Codes

| Code | Meaning | Typical `error.code` |
|---|---|---|
| 200 | OK | — |
| 201 | Created | — |
| 204 | No content | — |
| 400 | Malformed / business-rule violation | `BAD_REQUEST`, `DEADLINE_PASSED`, `ATTEMPT_LIMIT_REACHED` |
| 401 | Missing/invalid/expired token | `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS` |
| 403 | Authenticated but not allowed | `FORBIDDEN`, `ACCOUNT_PENDING`, `ACCOUNT_REJECTED`, `ACCOUNT_SUSPENDED`, `NOT_ENROLLED` |
| 404 | Resource not found | `NOT_FOUND` |
| 409 | Conflict | `EMAIL_EXISTS`, `ALREADY_ENROLLED`, `DUPLICATE_FEEDBACK` |
| 413 | Payload too large | `FILE_TOO_LARGE` |
| 415 | Unsupported media type | `UNSUPPORTED_FILE_TYPE` |
| 422 | Validation failed | `VALIDATION_ERROR` |
| 429 | Rate limited | `RATE_LIMITED` |
| 500 | Server error | `INTERNAL_ERROR` |

## 6. Pagination, Sorting, Filtering, Search

| Feature | Query param | Example |
|---|---|---|
| Page | `page` (default 1) | `?page=2` |
| Page size | `limit` (default 20, max 100) | `?limit=50` |
| Sort | `sort` comma list, `-` = desc | `?sort=-createdAt,title` |
| Filter | field name, exact match | `?status=published&subject=665f...` |
| Range | `field[gte]`, `field[lte]` | `?deadline[gte]=2026-12-01` |
| Search | `q` (text index) | `?q=analytics` |
| Fields | `fields` projection | `?fields=title,slug,thumbnailUrl` |

Unknown query params are ignored; invalid values return `422`.

## 7. Validation Rules

- Every route has a Zod/Joi schema for `params`, `query`, and `body`; unknown body keys are **stripped or rejected** (`strict`).
- Strings are trimmed; emails lowercased.
- Password: ≥ 8 chars, upper + lower + digit.
- File uploads: allowed MIME — `application/pdf`, `image/png|jpeg`, `video/mp4`, PowerPoint (`.ppt/.pptx`), Word (`.doc/.docx`); max sizes: image 5 MB, document 50 MB, video 1 GB (or `externalUrl`).

## 8. Rate Limiting

| Scope | Limit |
|---|---|
| Global | 300 req / 15 min / IP |
| `POST /auth/login`, `/auth/register`, `/auth/forgot-password` | 5–10 req / 15 min / IP + identifier |
| Uploads | 20 / hour / user |

Headers returned: `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, `Retry-After` (on 429).

## 9. Security Headers & CORS

- `helmet` defaults, HSTS, no `X-Powered-By`.
- CORS allow-list from `CLIENT_URL` and `WEB_URL`; `credentials: true` for session cookies.
- Sensitive fields (`passwordHash`, `correctOptionIds` for trainees, refresh tokens) are **never** serialized.

## 10. File Upload Pattern

Preferred (large files): **pre-signed upload**
1. `POST /uploads/presign` `{ fileName, mimeType, sizeBytes, purpose }` → `{ uploadUrl, fileKey, expiresIn }`
2. Client `PUT`s file directly to storage.
3. Client calls the resource endpoint (e.g., `POST /library-items`) with `fileKey`.

Small files (avatar, certificates ≤ 5 MB) may use `multipart/form-data` directly.
Downloads return short-lived signed URLs: `GET /library-items/:id/download` → `{ url, expiresIn }`.

## 11. Naming Reference for Error Codes (excerpt)

`UNAUTHENTICATED · TOKEN_EXPIRED · INVALID_CREDENTIALS · FORBIDDEN · ACCOUNT_PENDING · NOT_FOUND · VALIDATION_ERROR · EMAIL_EXISTS · ALREADY_ENROLLED · NOT_ENROLLED · COURSE_FULL · ASSESSMENT_NOT_OPEN · DEADLINE_PASSED · ATTEMPT_LIMIT_REACHED · TIME_LIMIT_EXCEEDED · FILE_TOO_LARGE · UNSUPPORTED_FILE_TYPE · RATE_LIMITED · INTERNAL_ERROR`

## 12. Code Standards (Server)

```js
// utils/ApiError.js
class ApiError extends Error {
  constructor(statusCode, code, message, details) {
    super(message); this.statusCode = statusCode; this.code = code; this.details = details;
  }
}

// utils/asyncHandler.js
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Example route
router.post('/',
  authenticate, authorize('admin'),
  validate(createCourseSchema),
  asyncHandler(courseController.create)
);
```

- One central `errorHandler` converts `ApiError`, Mongoose, JWT, and Zod errors into the standard envelope.
- Controllers never call `res.status().json()` with ad-hoc shapes; use `ApiResponse.ok/created/paginated`.
- Log with request ID; do not log passwords, tokens, or full PII.

---

# Endpoint Catalog

Legend — **Auth**: P = Public, A = any authenticated, T = Trainee, R = Trainer, D = Admin.

## 13. Auth — `/auth`

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | P | Sign up; status becomes `pending` |
| POST | `/auth/login` | P | Login; returns access token + sets refresh cookie |
| POST | `/auth/refresh` | P (cookie) | Rotate refresh token, return new access token |
| POST | `/auth/logout` | A | Revoke refresh token |
| POST | `/auth/forgot-password` | P | Email reset link |
| POST | `/auth/reset-password` | P | Reset with token |
| PATCH | `/auth/change-password` | A | Change own password |
| POST | `/auth/verify-email` | P | Verify email address with token (`AUTH-8`) |
| POST | `/auth/resend-verification` | A | Resend email verification link (`AUTH-8`) |
| GET | `/auth/me` | A | Current user |

**POST `/auth/register`**
```json
// request
{
  "name": "Anita Sharma",
  "email": "anita@org.in",
  "password": "Str0ngPass!",
  "organization": "Dept of Training",
  "requestedRole": "trainee"
}
// 201
{ "success": true, "message": "Registration successful. Awaiting admin approval.",
  "data": { "id": "665f...", "status": "pending" } }
```

**POST `/auth/login`**
```json
// request
{ "email": "anita@org.in", "password": "Str0ngPass!" }
// 200
{ "success": true, "data": {
    "accessToken": "eyJhbGciOi...",
    "expiresIn": 900,
    "user": { "id": "665f...", "name": "Anita Sharma", "role": "trainee", "status": "approved" } } }
// 403 pending
{ "success": false, "error": { "code": "ACCOUNT_PENDING", "message": "Your account is awaiting approval." } }
```

> **Session & UX Hint Cookies:** On `POST /auth/login` and `POST /auth/refresh` success, the server sets `refreshToken` (`httpOnly`, `path=/api/v1/auth`), `cc_csrf` (`httpOnly: false`, `path=/`), and non-authoritative UX hint cookies `cc_auth=1` and `cc_role=<role>` (`httpOnly: false`, `path=/`, `SameSite=Lax`, `Secure` in production, 7d max-age). All four cookies are cleared on `POST /auth/logout`, failed refresh, `POST /auth/reset-password`, and `PATCH /auth/change-password`. Hint cookies carry no authorization; the API enforces JWT + RBAC on every request.

## 14. Users & Profiles

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/profiles/me` | A | Own profile |
| PUT | `/profiles/me` | A | Replace/update own profile |
| PATCH | `/profiles/me/avatar` | A | Upload avatar (multipart) |
| POST | `/profiles/me/qualifications` | A | Add qualification |
| PATCH | `/profiles/me/qualifications/:itemId` | A | Edit qualification |
| DELETE | `/profiles/me/qualifications/:itemId` | A | Remove qualification |
| POST/PATCH/DELETE | `/profiles/me/experience[/:itemId]` | A | Work experience CRUD |
| POST/PATCH/DELETE | `/profiles/me/skills[/:itemId]` | A | Skills CRUD |
| POST/PATCH/DELETE | `/profiles/me/certificates[/:itemId]` | T, R | External certificate CRUD (with file) |
| GET | `/profiles/:userId` | A | View another user's public profile (trainers visible to all; trainees visible to trainers/admins) |

**PUT `/profiles/me`**
```json
{
  "headline": "Data analyst",
  "bio": "5 years in public-sector analytics",
  "interests": ["Python", "Policy analysis"],
  "skills": [{ "name": "SQL", "level": "advanced" }],
  "qualifications": [{ "degree": "MSc Statistics", "institution": "Pune Univ", "year": 2019 }],
  "experience": [{ "title": "Analyst", "organization": "Govt", "from": "2019-07-01", "to": null }]
}
```

## 15. Admin — Users & Roles — `/admin/users`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/admin/users` | D | List/filter (`role`, `status`, `q`) |
| GET | `/admin/users/pending` | D | Pending approvals |
| GET | `/admin/users/:id` | D | User detail |
| PATCH | `/admin/users/:id/approve` | D | Approve (optional `role` override) |
| PATCH | `/admin/users/:id/reject` | D | Reject, body `{ "reason": "..." }` |
| PATCH | `/admin/users/:id/role` | D | Change role `{ "role": "trainer" }` |
| PATCH | `/admin/users/:id/status` | D | Suspend / reactivate |
| POST | `/admin/users/bulk-approve` | D | `{ "ids": [...] }` |
| DELETE | `/admin/users/:id` | D | Soft delete |

## 16. Subjects — `/subjects`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/subjects` | A | List |
| POST | `/subjects` | D | Create |
| PATCH | `/subjects/:id` | D | Update |
| DELETE | `/subjects/:id` | D | Deactivate |

## 17. Courses — `/courses`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/courses/public` | P | Public published-only catalog (filters: `subject`, `level`, `trainer`, `isFeatured`, `q`; omits trainer email/PII) |
| GET | `/courses/public/:idOrSlug` | P | Public published-only course detail by ID or slug |
| GET | `/courses` | A | Catalog (filters: `subject`, `level`, `trainer`, `status`, `isFeatured`, `q`); trainees see only `published` |
| GET | `/courses/:id` | A | Detail |
| POST | `/courses` | D | Create |
| PATCH | `/courses/:id` | D | Update |
| PATCH | `/courses/:id/status` | D | `draft/published/archived` |
| PUT | `/courses/:id/trainers` | D | Assign trainers `{ "trainerIds": [...] }` |
| DELETE | `/courses/:id` | D | Soft delete |
| GET | `/courses/:id/participants` | R(own), D | Enrolled trainees |

**POST `/courses`**
```json
{
  "title": "Data Analytics 101",
  "description": "Foundations of analytics",
  "subject": "665a...",
  "level": "beginner",
  "durationHours": 20,
  "startDate": "2027-01-10T00:00:00.000Z",
  "endDate": "2027-02-10T00:00:00.000Z",
  "capacity": 100,
  "passPercentage": 60,
  "trainers": ["665b..."]
}
```

## 18. Enrollments

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/courses/:courseId/enrollments` | T | Enroll self |
| DELETE | `/courses/:courseId/enrollments/me` | T | Drop |
| GET | `/enrollments/me` | T | My enrollments + progress |
| PATCH | `/enrollments/:id/progress` | T | `{ "progressPercent": 40 }` or mark resource complete |
| GET | `/enrollments` | D | All enrollments (filters) |

## 19. Questionnaires & Questions (MCQ Assessments)

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/questionnaires` | A | List (T: enrolled & published; R: own; D: all). Filters: `course`, `subject`, `status` |
| POST | `/questionnaires` | R, D | Create (title, course, subject, duration, marks, `opensAt`, `deadline`, `maxAttempts`) |
| GET | `/questionnaires/:id` | A | Detail (no answers for trainees) |
| PATCH | `/questionnaires/:id` | R(own), D | Update |
| PATCH | `/questionnaires/:id/status` | R(own), D | `published` / `closed` |
| POST | `/questionnaires/:id/duplicate` | R(own), D | Clone |
| DELETE | `/questionnaires/:id` | R(own), D | Delete if no attempts, else archive |
| GET | `/questionnaires/:id/questions` | R(own), D | Questions **with** answer keys |
| POST | `/questionnaires/:id/questions` | R(own), D | Add question |
| POST | `/questionnaires/:id/questions/import` | R(own), D | CSV import |
| PATCH | `/questionnaires/:id/questions/:questionId` | R(own), D | Update |
| DELETE | `/questionnaires/:id/questions/:questionId` | R(own), D | Delete |
| PATCH | `/questionnaires/:id/questions/reorder` | R(own), D | `{ "order": ["q1","q2"] }` |

**POST `/questionnaires`**
```json
{
  "title": "Module 1 Quiz",
  "course": "665c...",
  "subject": "665a...",
  "instructions": "Choose the best answer.",
  "durationMinutes": 30,
  "passMarks": 12,
  "opensAt": "2027-01-15T04:00:00.000Z",
  "deadline": "2027-01-20T12:00:00.000Z",
  "maxAttempts": 1,
  "shuffleQuestions": true
}
```

**POST `/questionnaires/:id/questions`**
```json
{
  "text": "Which measure is robust to outliers?",
  "options": [
    { "id": "a", "text": "Mean" },
    { "id": "b", "text": "Median" },
    { "id": "c", "text": "Range" },
    { "id": "d", "text": "Variance" }
  ],
  "correctOptionIds": ["b"],
  "marks": 1,
  "explanation": "Median is not affected by extreme values."
}
```

## 20. Attempts

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/questionnaires/:id/attempts` | T | Start attempt (validates enrollment, window, limit). Returns questions **without** answers |
| PATCH | `/attempts/:id/answers` | T | Autosave `{ "answers": [{ "question": "...", "selectedOptionIds": ["b"] }] }` |
| POST | `/attempts/:id/submit` | T | Final submit; returns score |
| GET | `/attempts/me` | T | My attempt history |
| GET | `/attempts/:id` | T(own), R(own course), D | Result detail (explanations shown per questionnaire setting) |
| GET | `/questionnaires/:id/attempts` | R(own), D | All attempts for questionnaire |

**POST `/attempts/:id/submit` → 200**
```json
{ "success": true, "data": {
    "id": "...", "score": 14, "totalMarks": 20, "percentage": 70, "passed": true,
    "submittedAt": "2027-01-16T05:21:10.000Z" } }
```

## 21. Trainer Monitoring — `/trainer`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/trainer/dashboard/summary` | R | Summary: courses, trainees, pending questionnaires, avg scores |
| GET | `/trainer/questionnaires/:id/participation` | R(own), D | Enrolled / attempted / not attempted lists |
| GET | `/trainer/questionnaires/:id/performance` | R(own), D | Avg, median, pass rate, score distribution, per-question % correct |
| GET | `/trainer/questionnaires/:id/trainee-results` | R(own), D | Trainee-wise progress & scores |
| GET | `/trainer/questionnaires/:id/export` | R(own), D | CSV (`?format=csv`) |

## 22. Trainer Library — `/library-items`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/library-items` | A | Browse (filters: `type`, `subject`, `course`, `uploadedBy`, `tag`, `isFeatured`, `isHidden`, `q`); visibility & moderation rules applied |
| POST | `/library-items` | R, D | Create (with `fileKey` or `externalUrl`); creates draft `new_content` announcement suggestion |
| GET | `/library-items/:id` | A | Detail (increments views) |
| PATCH | `/library-items/:id` | R(own), D | Update metadata; admin may toggle `isFeatured` and `isHidden` |
| DELETE | `/library-items/:id` | R(own), D | Delete |
| GET | `/library-items/:id/download` | A | Signed URL (increments downloads) |
| POST | `/library-items/:id/complete` | T | Mark course-linked library resource complete |
| GET | `/library-items/mine` | R | My uploads |

## 23. Feedback — `/feedback`

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/feedback` | T | `{ "targetType": "course", "targetId": "...", "rating": 4, "comment": "...", "isAnonymous": true }` |
| GET | `/feedback` | T(own), R(own targets), D | List with filters (`targetType`, `targetId`, `course`, `rating`, `isHidden`); identity hidden if anonymous |
| GET | `/feedback/summary` | R(own), D | Avg rating, 1–5 distribution, count |
| PATCH | `/feedback/:id` | T(own), D | Trainee edit within 7 days, or admin moderation (`isHidden`) |
| DELETE | `/feedback/:id` | D | Moderate / remove |

## 24. Competency Mapping — `/competency`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/competency` | R(own), D | List records (`trainer`, `subject`) |
| POST | `/competency` | R, D | Declare `{ "subject": "...", "proficiency": 4, "yearsOfExperience": 6, "certifications": ["..."] }` |
| PATCH | `/competency/:id` | R(own), D | Update |
| PATCH | `/competency/:id/verify` | D | Verify/unverify |
| DELETE | `/competency/:id` | R(own), D | Remove |
| GET | `/competency/match?subject=:id&limit=10` | D | Ranked trainers for subject |
| GET | `/competency/matrix` | D | Trainer × subject matrix + gap list |
| GET | `/competency/recommendations?limit=6` | A | Personalized published course recommendations from user profile skills/interests (excludes enrolled) |

**GET `/competency/match` → 200**
```json
{ "success": true, "data": [
  { "trainer": { "id": "...", "name": "Rahul Verma" }, "score": 0.91,
    "proficiency": 5, "yearsOfExperience": 8, "avgRating": 4.6, "verified": true }
] }
```

## 25. Announcements & Homepage — `/announcements`, `/home`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/home` | P | Aggregated homepage payload: pinned/latest announcements, achievements, new content, featured courses, stats |
| GET | `/announcements` | P | Published items (`type`, pagination) |
| GET | `/announcements/:id` | P | Detail |
| POST | `/announcements` | D | Create (`type`: `notification` \| `announcement` \| `achievement` \| `new_content`) |
| PATCH | `/announcements/:id` | D | Update (pin, schedule, expire) |
| DELETE | `/announcements/:id` | D | Delete |

**POST `/announcements`**
```json
{
  "type": "achievement",
  "title": "50 trainees certified in Data Analytics",
  "body": "Congratulations to all!",
  "imageUrl": "https://cdn.../a.jpg",
  "pinned": true,
  "publishAt": "2027-02-12T04:00:00.000Z",
  "expiresAt": "2027-03-12T04:00:00.000Z"
}
```

## 26. In-App Notifications — `/notifications`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/notifications` | A | My notifications (`?unread=true`) |
| PATCH | `/notifications/:id/read` | A | Mark read |
| PATCH | `/notifications/read-all` | A | Mark all read |

## 27. Certificates — `/certificates`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/certificates/me` | T | My certificates |
| GET | `/certificates/:id` | T(own), R, D | Certificate details |
| GET | `/certificates/:id/download` | T(own), R, D | Signed PDF URL |
| GET | `/certificates/verify/:code` | P | Public verification |
| GET | `/certificates` | D | All issued (`?course=`, `?trainee=`, `?revoked=`) |
| POST | `/certificates/issue` | R, D | Issue certificate for completed enrollment (`{ enrollmentId }`) |
| POST | `/certificates/:id/revoke` | D | Revoke certificate (`{ reason }`) |
| GET | `/certificates/questionnaires/:id/export` | R, D | Export questionnaire results CSV |
| POST | `/certificates/questionnaires/:id/import` | R, D | Import questions from CSV (`{ csv }`) |

## 28. Analytics & Reports (Admin) — `/admin/analytics`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/admin/analytics/overview` | D | Totals: users by role/status, courses, enrollments, assessments, certificates |
| GET | `/admin/analytics/enrollments` | D | Time series (`from`, `to`, `groupBy=day|week|month`) |
| GET | `/admin/analytics/assessments` | D | Attempts, pass rate, avg score by subject/course |
| GET | `/admin/analytics/participation` | D | Participation rate by course/trainer |
| GET | `/admin/analytics/feedback` | D | Average ratings by course/trainer |
| GET | `/admin/analytics/certifications` | D | Issued by period/course |
| GET | `/admin/reports/:type/export` | D | CSV/PDF (`type`: enrollments, assessments, certifications, users) |
| POST | `/admin/counters/reconcile` | D | Recompute denormalized course & questionnaire counters |
| GET | `/admin/audit-logs` | D | Admin action log |

**GET `/admin/analytics/overview` → 200**
```json
{ "success": true, "data": {
  "users": { "trainee": 820, "trainer": 34, "admin": 3, "pending": 12 },
  "courses": { "published": 46, "draft": 7 },
  "enrollments": 3120,
  "assessments": { "conducted": 210, "avgScore": 68.4, "passRate": 0.74 },
  "certificates": 540,
  "participationRate": 0.82
} }
```

## 29. Uploads — `/uploads`

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/uploads/presign` | A | Get pre-signed URL (`purpose`: `avatar`, `certificate`, `library`, `thumbnail`) |

## 30. Permission Matrix (summary)

| Resource | Trainee | Trainer | Admin |
|---|---|---|---|
| Own profile | RW | RW | RW |
| Users / roles | — | — | RW |
| Courses | R (published) | R (assigned) | RW |
| Enrollments | RW (own) | R (own courses) | R |
| Questionnaires | R (enrolled, no answers) | RW (own) | RW |
| Attempts | RW (own) | R (own courses) | R |
| Library | R | RW (own) | RW |
| Feedback | W (own) / R own | R (own targets) | R / moderate |
| Competency | — | RW (own declare) | RW + verify |
| Announcements | R | R | RW |
| Analytics | — | Own dashboard | Full |

## 31. Changelog Policy

- Every endpoint change updates this file in the same PR.
- Deprecations are announced with a `Deprecation` response header and removed no sooner than one minor release later.
- An OpenAPI 3.1 spec (`/api/v1/docs`) is generated from the Zod schemas and must match this document:

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/docs` | P | Interactive OpenAPI 3.1 HTML endpoint explorer |
| GET | `/docs/openapi.json` | P | OpenAPI 3.1.0 JSON specification generated from Express routes & Zod schemas |
