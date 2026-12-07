# Model.md — Capacity Connect Database Design

Database: **MongoDB 7** · ODM: **Mongoose 8** · Companion to `Architecture.md`, `PRD.md`, `API.md`.

---

## 1. Conventions

| Topic | Rule |
|---|---|
| Collection names | lowercase snake_case, plural (`library_items`) |
| Mongoose model names | PascalCase singular (`LibraryItem`) |
| Field names | camelCase |
| Primary key | `_id: ObjectId`; API exposes it as `id` via a `toJSON` transform |
| References | `ObjectId` with `ref`; named after the entity (`course`, `trainee`) |
| Timestamps | `{ timestamps: true }` → `createdAt`, `updatedAt` on every collection |
| Soft delete | `isDeleted: Boolean` + `deletedAt` on `users`, `courses`, `library_items`, `questionnaires`; default queries filter `isDeleted: false` (via a Mongoose query middleware) |
| Enums | lowercase snake_case strings, defined once in `server/src/constants/enums.js` |
| Strings | `trim: true`; emails `lowercase: true` |
| Versioning | `versionKey: false` except `questionnaires` (optimistic concurrency while editing) |
| Sensitive fields | `select: false` (`passwordHash`, token hashes); never serialized |

### Shared transform (all schemas)
```js
schema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => { ret.id = ret._id; delete ret._id; delete ret.__v; return ret; }
});
```

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
  USERS ||--o| PROFILES : "has one"
  USERS ||--o{ REFRESH_TOKENS : owns
  USERS ||--o{ COURSES : "trains / creates"
  SUBJECTS ||--o{ COURSES : classifies
  COURSES ||--o{ ENROLLMENTS : has
  USERS ||--o{ ENROLLMENTS : "trainee enrolls"
  COURSES ||--o{ QUESTIONNAIRES : has
  QUESTIONNAIRES ||--o{ QUESTIONS : contains
  QUESTIONNAIRES ||--o{ ATTEMPTS : receives
  USERS ||--o{ ATTEMPTS : submits
  SUBJECTS ||--o{ LIBRARY_ITEMS : categorizes
  USERS ||--o{ LIBRARY_ITEMS : uploads
  COURSES ||--o{ FEEDBACK : receives
  USERS ||--o{ FEEDBACK : gives
  USERS ||--o{ COMPETENCIES : "trainer declares"
  SUBJECTS ||--o{ COMPETENCIES : "mapped to"
  ENROLLMENTS ||--o| CERTIFICATES : earns
  USERS ||--o{ ANNOUNCEMENTS : "admin publishes"
  USERS ||--o{ NOTIFICATIONS : receives
  USERS ||--o{ AUDIT_LOGS : performs
```

### Relationship summary

| Relationship | Type | Implementation |
|---|---|---|
| User ↔ Profile | 1 : 1 | `profiles.user` unique ref |
| Course ↔ Trainer | M : N | `courses.trainers[]` (array of refs) |
| Course ↔ Trainee | M : N | via `enrollments` (join collection with its own data) |
| Questionnaire → Questions | 1 : N | `questions.questionnaire` ref (separate collection) |
| Questionnaire → Attempts | 1 : N | `attempts.questionnaire` ref; answers embedded in attempt |
| Trainer ↔ Subject | M : N | via `competencies` (join with proficiency data) |

---

## 3. Embed vs Reference Decisions

| Data | Choice | Reason |
|---|---|---|
| Qualifications, experience, skills, certificates in profile | **Embed** (arrays) | Always read with the profile; small, bounded (< ~50 items) |
| MCQ options inside a question | **Embed** | Read/written together; max ~6 options |
| Answers inside an attempt | **Embed** | Immutable snapshot, read with attempt, bounded by question count |
| Questions of a questionnaire | **Reference** | Large banks, answer keys must be excluded from trainee reads, independent reordering/edits |
| Enrollment | **Separate collection** | Carries status/progress; queried from both sides |
| Library file metadata | **Embed** `file` object | 1:1 with item |
| Feedback | **Separate collection** | Aggregated across courses/trainers |
| Counters (views/downloads) | **Embed** numeric fields on item | Updated with atomic `$inc` |

---

## 4. Enumerations

```js
ROLES            = ['trainee', 'trainer', 'admin']
USER_STATUS      = ['pending', 'approved', 'rejected', 'suspended']
SKILL_LEVEL      = ['beginner', 'intermediate', 'advanced']
COURSE_LEVEL     = ['beginner', 'intermediate', 'advanced']
COURSE_STATUS    = ['draft', 'published', 'archived']
ENROLL_STATUS    = ['enrolled', 'in_progress', 'completed', 'dropped']
QUESTIONNAIRE_ST = ['draft', 'published', 'closed']
ATTEMPT_STATUS   = ['in_progress', 'submitted', 'auto_submitted']
LIBRARY_TYPE     = ['video', 'presentation', 'document', 'link']
LIBRARY_VISIBLE  = ['enrolled', 'all_trainees']
FEEDBACK_TARGET  = ['course', 'trainer', 'content']
ANNOUNCE_TYPE    = ['notification', 'announcement', 'achievement', 'new_content']
NOTIFY_TYPE      = ['account', 'enrollment', 'assessment', 'deadline', 'content', 'certificate', 'system']
```

---

## 5. Collection Specifications

Legend: **R** = required · **U** = unique · **I** = indexed · **—** = optional.

### 5.1 `users`

| Field | Type | R | Notes |
|---|---|---|---|
| name | String | R | 2–100 chars |
| email | String | R, U | lowercase, validated |
| passwordHash | String | R | scrypt (or bcrypt cost 12), `select: false` |
| role | String enum | R | default `trainee` |
| requestedRole | String enum | — | role asked at signup (`trainee`/`trainer`) |
| status | String enum | R | default `pending` |
| organization | String | — | |
| designation | String | — | |
| phone | String | — | E.164 recommended |
| emailVerified | Boolean | — | default `false` |
| rejectionReason | String | — | set on reject |
| approvedBy | ObjectId → users | — | admin |
| approvedAt | Date | — | |
| failedLoginCount | Number | — | default 0; reset on success |
| lockUntil | Date | — | temporary lockout |
| lastLoginAt | Date | — | |
| isDeleted / deletedAt | Boolean / Date | — | soft delete |

**Indexes**
```js
{ email: 1 }                         // unique
{ role: 1, status: 1 }               // admin filters, pending list
{ status: 1, createdAt: -1 }         // approval queue
{ name: 'text', email: 'text' }      // admin search (or regex on name)
```

```js
// models/User.js
const userSchema = new Schema({
  name:  { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true,
           match: /^\S+@\S+\.\S+$/ },
  passwordHash: { type: String, required: true, select: false },
  role:   { type: String, enum: ROLES, default: 'trainee', index: true },
  requestedRole: { type: String, enum: ['trainee', 'trainer'] },
  status: { type: String, enum: USER_STATUS, default: 'pending', index: true },
  organization: String, designation: String, phone: String,
  emailVerified: { type: Boolean, default: false },
  rejectionReason: String,
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  approvedAt: Date,
  failedLoginCount: { type: Number, default: 0 },
  lockUntil: Date,
  lastLoginAt: Date,
  isDeleted: { type: Boolean, default: false },
  deletedAt: Date
}, { timestamps: true });

userSchema.index({ role: 1, status: 1 });
userSchema.index({ status: 1, createdAt: -1 });
```

---

### 5.2 `profiles`

| Field | Type | R | Notes |
|---|---|---|---|
| user | ObjectId → users | R, U | one profile per user |
| headline | String | — | max 150 |
| bio | String | — | max 2000 |
| avatarUrl / avatarKey | String | — | |
| dateOfBirth | Date | — | optional |
| location | String | — | |
| qualifications[] | Array | — | `{ _id, degree R, institution R, fieldOfStudy, year, grade }` |
| experience[] | Array | — | `{ _id, title R, organization R, from R, to (null=current), description }` |
| interests[] | [String] | — | lowercase tags |
| skills[] | Array | — | `{ _id, name R, level enum }` |
| certificates[] | Array | — | `{ _id, title R, issuer, issuedOn, expiresOn, fileUrl, fileKey, credentialId }` |
| completeness | Number | — | 0–100, computed on save |

**Indexes**
```js
{ user: 1 }                          // unique
{ 'skills.name': 1 }                 // skill search / course recommendation
{ interests: 1 }
```

```js
const profileSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  headline: { type: String, maxlength: 150 },
  bio: { type: String, maxlength: 2000 },
  avatarUrl: String, avatarKey: String, location: String,
  qualifications: [{ degree: { type: String, required: true }, institution: { type: String, required: true },
                     fieldOfStudy: String, year: Number, grade: String }],
  experience: [{ title: { type: String, required: true }, organization: { type: String, required: true },
                 from: { type: Date, required: true }, to: { type: Date, default: null }, description: String }],
  interests: [{ type: String, lowercase: true, trim: true }],
  skills: [{ name: { type: String, required: true, trim: true },
             level: { type: String, enum: SKILL_LEVEL, default: 'beginner' } }],
  certificates: [{ title: { type: String, required: true }, issuer: String, issuedOn: Date,
                   expiresOn: Date, fileUrl: String, fileKey: String, credentialId: String }],
  completeness: { type: Number, default: 0, min: 0, max: 100 }
}, { timestamps: true });
```

---

### 5.3 `refresh_tokens`

| Field | Type | R | Notes |
|---|---|---|---|
| user | ObjectId → users | R | |
| tokenHash | String | R, U | SHA-256 of token, `select: false` |
| family | String | R | rotation family id; reuse of old token revokes family |
| userAgent, ip | String | — | |
| expiresAt | Date | R | **TTL index** |
| revokedAt | Date | — | |
| replacedBy | ObjectId | — | next token in chain |

**Indexes**
```js
{ tokenHash: 1 }                              // unique
{ user: 1, revokedAt: 1 }
{ expiresAt: 1 }, { expireAfterSeconds: 0 }   // TTL auto-cleanup
```

### 5.4 `password_reset_tokens`

| Field | Type | R | Notes |
|---|---|---|---|
| user | ObjectId → users | R | |
| tokenHash | String | R, U | |
| expiresAt | Date | R | 30 min; TTL index |
| usedAt | Date | — | single-use |

---

### 5.5 `subjects`

| Field | Type | R | Notes |
|---|---|---|---|
| name | String | R, U | |
| code | String | R, U | e.g. `DA101`, uppercase |
| description | String | — | |
| parent | ObjectId → subjects | — | optional hierarchy |
| isActive | Boolean | — | default true |

**Indexes:** `{ name: 1 }` unique, `{ code: 1 }` unique, `{ isActive: 1 }`.

---

### 5.6 `courses`

| Field | Type | R | Notes |
|---|---|---|---|
| title | String | R | 3–200 |
| slug | String | R, U | generated from title |
| description | String | R | |
| subject | ObjectId → subjects | R | |
| trainers | [ObjectId → users] | R | each must have role `trainer` |
| thumbnailUrl / thumbnailKey | String | — | |
| level | String enum | — | |
| durationHours | Number | — | ≥ 0 |
| startDate / endDate | Date | — | `endDate ≥ startDate` |
| capacity | Number | — | null = unlimited |
| enrolledCount | Number | — | denormalized, updated with `$inc` |
| passPercentage | Number | — | default 60, 0–100 |
| status | String enum | R | default `draft` |
| tags | [String] | — | |
| avgRating / ratingCount | Number | — | denormalized from feedback |
| createdBy | ObjectId → users | R | admin |
| isDeleted / deletedAt | | — | soft delete |

**Indexes**
```js
{ slug: 1 }                                 // unique
{ subject: 1, status: 1 }
{ trainers: 1, status: 1 }
{ status: 1, startDate: 1 }
{ title: 'text', description: 'text', tags: 'text' }   // catalog search
```

```js
const courseSchema = new Schema({
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 200 },
  slug:  { type: String, required: true, unique: true },
  description: { type: String, required: true },
  subject: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
  trainers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  level: { type: String, enum: COURSE_LEVEL, default: 'beginner' },
  durationHours: { type: Number, min: 0 },
  startDate: Date, endDate: Date,
  capacity: { type: Number, min: 1 },
  enrolledCount: { type: Number, default: 0 },
  passPercentage: { type: Number, default: 60, min: 0, max: 100 },
  status: { type: String, enum: COURSE_STATUS, default: 'draft' },
  tags: [String],
  avgRating: { type: Number, default: 0 }, ratingCount: { type: Number, default: 0 },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  isDeleted: { type: Boolean, default: false }, deletedAt: Date
}, { timestamps: true });
```

---

### 5.7 `enrollments`

| Field | Type | R | Notes |
|---|---|---|---|
| course | ObjectId → courses | R | |
| trainee | ObjectId → users | R | |
| status | String enum | R | default `enrolled` |
| progressPercent | Number | — | 0–100 |
| completedResources | [ObjectId → library_items] | — | drives progress |
| enrolledAt | Date | R | default now |
| completedAt | Date | — | |
| droppedAt | Date | — | |
| finalScorePercent | Number | — | aggregated assessment result |

**Indexes**
```js
{ course: 1, trainee: 1 }              // UNIQUE — prevents double enrollment
{ trainee: 1, status: 1 }              // "My learning"
{ course: 1, status: 1 }               // trainer/admin views
```

---

### 5.8 `questionnaires`

| Field | Type | R | Notes |
|---|---|---|---|
| title | String | R | |
| course | ObjectId → courses | R | |
| subject | ObjectId → subjects | R | usually inherited from course |
| createdBy | ObjectId → users | R | trainer (ownership) |
| instructions | String | — | |
| durationMinutes | Number | R | time limit per attempt |
| totalMarks | Number | — | recomputed when questions change |
| passMarks | Number | R | ≤ totalMarks |
| questionCount | Number | — | denormalized |
| opensAt | Date | R | |
| deadline | Date | R | `deadline > opensAt` |
| maxAttempts | Number | — | default 1 |
| shuffleQuestions / shuffleOptions | Boolean | — | |
| showAnswersAfter | String enum | — | `never` \| `submission` \| `deadline` |
| status | String enum | R | default `draft` |
| isDeleted / deletedAt | | — | |

**Indexes**
```js
{ course: 1, status: 1 }
{ createdBy: 1, status: 1 }
{ subject: 1 }
{ status: 1, deadline: 1 }             // deadline job scans
```

### 5.9 `questions`

| Field | Type | R | Notes |
|---|---|---|---|
| questionnaire | ObjectId → questionnaires | R | |
| text | String | R | sanitized rich text allowed |
| imageUrl | String | — | |
| options[] | Array | R | `{ id: 'a'..'f', text }` — 2 to 6 options |
| correctOptionIds | [String] | R, `select: false` | ≥ 1; must exist in options |
| type | String | — | `single` \| `multiple` (derived from correct count) |
| marks | Number | R | default 1 |
| negativeMarks | Number | — | default 0 |
| explanation | String | — | `select: false` until allowed |
| order | Number | R | |

**Indexes:** `{ questionnaire: 1, order: 1 }`.

```js
const questionSchema = new Schema({
  questionnaire: { type: Schema.Types.ObjectId, ref: 'Questionnaire', required: true, index: true },
  text: { type: String, required: true },
  options: { type: [{ _id: false, id: String, text: { type: String, required: true } }],
             validate: v => v.length >= 2 && v.length <= 6 },
  correctOptionIds: { type: [String], required: true, select: false,
                      validate: v => v.length >= 1 },
  marks: { type: Number, default: 1, min: 0 },
  negativeMarks: { type: Number, default: 0, min: 0 },
  explanation: { type: String, select: false },
  order: { type: Number, required: true }
}, { timestamps: true });
questionSchema.index({ questionnaire: 1, order: 1 });
```

### 5.10 `attempts`

| Field | Type | R | Notes |
|---|---|---|---|
| questionnaire | ObjectId → questionnaires | R | |
| trainee | ObjectId → users | R | |
| course | ObjectId → courses | R | denormalized for analytics |
| attemptNo | Number | R | 1-based |
| startedAt | Date | R | server time |
| expiresAt | Date | R | `min(startedAt + duration, deadline)` |
| submittedAt | Date | — | |
| questionOrder | [ObjectId] | — | stored when shuffled |
| answers[] | Array | — | `{ question, selectedOptionIds[], isCorrect, marksAwarded }` |
| score | Number | — | |
| totalMarks | Number | — | snapshot |
| percentage | Number | — | |
| passed | Boolean | — | |
| status | String enum | R | default `in_progress` |

**Indexes**
```js
{ questionnaire: 1, trainee: 1, attemptNo: 1 }   // unique
{ trainee: 1, submittedAt: -1 }
{ questionnaire: 1, status: 1 }
{ status: 1, expiresAt: 1 }                      // auto-submit job
{ course: 1, trainee: 1 }
```

---

### 5.11 `library_items` (Trainer Library)

| Field | Type | R | Notes |
|---|---|---|---|
| title | String | R | |
| description | String | — | |
| type | String enum | R | |
| subject | ObjectId → subjects | R | |
| course | ObjectId → courses | — | optional link |
| uploadedBy | ObjectId → users | R | trainer |
| file | Object | — | `{ url, key, mimeType, sizeBytes, durationSec, originalName }` |
| externalUrl | String | — | required when `type = link` or no file |
| thumbnailUrl | String | — | |
| tags | [String] | — | |
| visibility | String enum | R | default `enrolled` |
| views / downloads | Number | — | atomic `$inc` |
| isFeatured | Boolean | — | admin highlights on homepage |
| isDeleted / deletedAt | | — | |

Validation: exactly one of `file` or `externalUrl` must be present.

**Indexes**
```js
{ subject: 1, type: 1 }
{ course: 1 }
{ uploadedBy: 1, createdAt: -1 }
{ visibility: 1, createdAt: -1 }
{ title: 'text', description: 'text', tags: 'text' }
```

### 5.12 `feedback`

| Field | Type | R | Notes |
|---|---|---|---|
| trainee | ObjectId → users | R | stored even if anonymous; hidden at serialization |
| course | ObjectId → courses | R | |
| targetType | String enum | R | `course` \| `trainer` \| `content` |
| targetId | ObjectId | R | course / trainer user / library item |
| rating | Number | R | integer 1–5 |
| comment | String | — | max 1000 |
| isAnonymous | Boolean | — | default false |
| isHidden | Boolean | — | admin moderation |

**Indexes**
```js
{ trainee: 1, targetType: 1, targetId: 1 }   // unique — one feedback per target
{ course: 1, targetType: 1 }
{ targetType: 1, targetId: 1, rating: 1 }    // rating aggregation
```

### 5.13 `competencies`

| Field | Type | R | Notes |
|---|---|---|---|
| trainer | ObjectId → users | R | role must be `trainer` |
| subject | ObjectId → subjects | R | |
| proficiency | Number | R | 1–5 |
| yearsOfExperience | Number | — | ≥ 0 |
| certifications | [String] | — | |
| evidenceUrls | [String] | — | |
| verified | Boolean | — | default false |
| verifiedBy | ObjectId → users | — | admin |
| verifiedAt | Date | — | |
| notes | String | — | admin notes |

**Indexes**
```js
{ trainer: 1, subject: 1 }        // unique
{ subject: 1, proficiency: -1 }   // "who can train X"
{ verified: 1 }
```

### 5.14 `certificates`

| Field | Type | R | Notes |
|---|---|---|---|
| enrollment | ObjectId → enrollments | R, U | |
| trainee | ObjectId → users | R | |
| course | ObjectId → courses | R | |
| certificateNo | String | R, U | e.g. `CC-2027-000123` (from `counters`) |
| verificationCode | String | R, U | random 12-char, used in public verify URL |
| issuedAt | Date | R | |
| scorePercent | Number | — | |
| pdf | Object | — | `{ url, key }` |
| revokedAt / revokeReason | | — | |

**Indexes:** `{ enrollment: 1 }` unique, `{ certificateNo: 1 }` unique, `{ verificationCode: 1 }` unique, `{ trainee: 1, issuedAt: -1 }`, `{ course: 1 }`.

### 5.15 `announcements` (homepage content)

| Field | Type | R | Notes |
|---|---|---|---|
| type | String enum | R | notification / announcement / achievement / new_content |
| title | String | R | max 200 |
| body | String | — | sanitized |
| imageUrl | String | — | |
| link | String | — | internal route or external URL |
| refModel / refId | String / ObjectId | — | links to course or library item for `new_content` |
| pinned | Boolean | — | default false |
| publishAt | Date | R | default now |
| expiresAt | Date | — | |
| isPublished | Boolean | — | toggled by publisher job/admin |
| publishedBy | ObjectId → users | R | admin |

**Indexes**
```js
{ isPublished: 1, pinned: -1, publishAt: -1 }   // homepage query
{ type: 1, publishAt: -1 }
{ expiresAt: 1 }
```

### 5.16 `notifications` (per-user, in-app)

| Field | Type | R | Notes |
|---|---|---|---|
| user | ObjectId → users | R | recipient |
| type | String enum | R | |
| title / message | String | R | |
| link | String | — | |
| meta | Mixed | — | e.g. `{ questionnaireId }` |
| readAt | Date | — | null = unread |
| createdAt | Date | R | |

**Indexes:** `{ user: 1, readAt: 1, createdAt: -1 }`, TTL `{ createdAt: 1 }, { expireAfterSeconds: 7776000 }` (90 days).

### 5.17 `audit_logs`

| Field | Type | R | Notes |
|---|---|---|---|
| actor | ObjectId → users | R | |
| action | String | R | `user.approve`, `user.role_change`, `course.publish`, `announcement.create`… |
| entityType / entityId | String / ObjectId | R | |
| before / after | Mixed | — | minimal diff, no secrets |
| ip, userAgent, requestId | String | — | |
| createdAt | Date | R | append-only (no update/delete in code) |

**Indexes:** `{ actor: 1, createdAt: -1 }`, `{ entityType: 1, entityId: 1 }`, `{ action: 1, createdAt: -1 }`.

### 5.18 `counters`

```js
{ _id: 'certificate-2027', seq: 123 }
// next = findOneAndUpdate({ _id }, { $inc: { seq: 1 } }, { upsert: true, new: true })
```

---

## 6. Referential Integrity (enforced in the service layer)

MongoDB has no foreign keys, so these rules are enforced in code (and tested):

| Rule | Where |
|---|---|
| Only `approved` users can be assigned as trainers / enrolled | course & enrollment services |
| `courses.trainers[*].role === 'trainer'` | course service |
| Cannot delete a subject that has courses / library items / competencies | subject service |
| Cannot hard-delete a questionnaire with attempts → archive (`closed` + `isDeleted`) | questionnaire service |
| Enrollment `$inc` of `courses.enrolledCount` and enrollment insert run in one transaction | enrollment service (`session.withTransaction`) |
| Feedback allowed only if an enrollment exists for (trainee, course) | feedback service |
| Role change or suspension revokes the user's refresh tokens | user service |
| Attempt creation requires `opensAt ≤ now ≤ deadline` and `attemptNo ≤ maxAttempts` | attempt service |
| Deleting a user cascades: soft-delete profile access, revoke tokens, keep attempts/feedback for records | user service |

Transactions require a **replica set** (MongoDB Atlas default; use a single-node replica set in local Docker).

---

## 7. Denormalized Fields & How They Stay Correct

| Field | Source of truth | Update trigger |
|---|---|---|
| `courses.enrolledCount` | `enrollments` | enroll / drop (`$inc` ±1 in transaction) |
| `courses.avgRating`, `ratingCount` | `feedback` | on feedback create/edit/hide (recompute via aggregation) |
| `questionnaires.totalMarks`, `questionCount` | `questions` | on question add/edit/delete |
| `attempts.course`, `attempts.totalMarks` | questionnaire at start | snapshot at attempt creation |
| `enrollments.progressPercent` | `completedResources` + passed assessments | on resource completion / attempt submit |
| `profiles.completeness` | profile content | pre-save hook |

A nightly `reconcileCounters` job recomputes these and logs any drift.

---

## 8. Key Queries & Supporting Indexes

| Use case | Query | Index used |
|---|---|---|
| Admin approval queue | `users.find({status:'pending'}).sort({createdAt:-1})` | `{status, createdAt}` |
| Course catalog | `courses.find({status:'published', subject, $text})` | `{subject,status}`, text |
| My learning | `enrollments.find({trainee, status:{$in:[...]}}).populate('course')` | `{trainee,status}` |
| Active questionnaires for trainee | `questionnaires.find({course:{$in:myCourses}, status:'published', deadline:{$gte:now}})` | `{course,status}` |
| Auto-submit job | `attempts.find({status:'in_progress', expiresAt:{$lte:now}})` | `{status,expiresAt}` |
| Homepage feed | `announcements.find({isPublished:true, $or:[{expiresAt:null},{expiresAt:{$gt:now}}]}).sort({pinned:-1,publishAt:-1}).limit(10)` | `{isPublished,pinned,publishAt}` |
| Trainers for subject | `competencies.find({subject}).sort({proficiency:-1})` | `{subject,proficiency}` |

### Aggregation: trainer performance on a questionnaire
```js
Attempt.aggregate([
  { $match: { questionnaire: qid, status: { $in: ['submitted', 'auto_submitted'] } } },
  { $group: {
      _id: null,
      attempts: { $sum: 1 },
      avgScore: { $avg: '$percentage' },
      passRate: { $avg: { $cond: ['$passed', 1, 0] } },
      max: { $max: '$percentage' }, min: { $min: '$percentage' } } }
]);
```

### Aggregation: per-question difficulty
```js
Attempt.aggregate([
  { $match: { questionnaire: qid, status: { $ne: 'in_progress' } } },
  { $unwind: '$answers' },
  { $group: { _id: '$answers.question',
              pctCorrect: { $avg: { $cond: ['$answers.isCorrect', 1, 0] } },
              responses: { $sum: 1 } } },
  { $sort: { pctCorrect: 1 } }
]);
```

### Aggregation: competency match score
```js
Competency.aggregate([
  { $match: { subject: sid } },
  { $lookup: { from: 'users', localField: 'trainer', foreignField: '_id', as: 'trainer' } },
  { $unwind: '$trainer' },
  { $match: { 'trainer.status': 'approved', 'trainer.isDeleted': false } },
  { $lookup: { from: 'feedback',
      let: { t: '$trainer._id' },
      pipeline: [{ $match: { $expr: { $and: [{ $eq: ['$targetType', 'trainer'] }, { $eq: ['$targetId', '$$t'] }] } } },
                 { $group: { _id: null, avg: { $avg: '$rating' } } }],
      as: 'r' } },
  { $addFields: {
      avgRating: { $ifNull: [{ $arrayElemAt: ['$r.avg', 0] }, 0] },
      score: { $add: [
        { $multiply: [0.5, { $divide: ['$proficiency', 5] }] },
        { $multiply: [0.2, { $divide: [{ $min: ['$yearsOfExperience', 10] }, 10] }] },
        { $multiply: [0.2, { $divide: [{ $ifNull: [{ $arrayElemAt: ['$r.avg', 0] }, 0] }, 5] }] },
        { $multiply: [0.1, { $cond: ['$verified', 1, 0] }] } ] } } },
  { $sort: { score: -1 } }, { $limit: 10 }
]);
```

---

## 9. Data Lifecycle & Retention

| Data | Retention | Mechanism |
|---|---|---|
| `refresh_tokens`, `password_reset_tokens` | until expiry | TTL index |
| `notifications` | 90 days | TTL index |
| `audit_logs` | 2 years (configurable) | archive job to cold storage |
| `attempts`, `feedback`, `certificates` | permanent while the org is active | soft-delete only on user erasure requests (anonymize `trainee` reference) |
| Soft-deleted users/courses | 30 days then purge job (optional) | scheduled job |
| Orphan files in object storage | weekly sweep | job compares `file.key` values against storage |

**Personal data erasure:** anonymize `users` (name → "Deleted User", email → hashed placeholder), delete profile, keep aggregates and attempts without PII.

---

## 10. Security Notes for the Data Layer

- `passwordHash`, `tokenHash`, `correctOptionIds`, and `explanation` use `select: false`; services opt in explicitly (`.select('+correctOptionIds')`) only for trainer/admin or for grading.
- Use `express-mongo-sanitize`; never spread `req.body` into queries.
- Least-privilege DB user for the app; separate read-only user for analytics.
- Encryption at rest (Atlas) and TLS in transit; IP allow-list or VPC peering.
- Sanitize rich-text fields (`questions.text`, `announcements.body`, `profiles.bio`) before storing.

---

## 11. Seed Data

`server/src/seeds/` provides idempotent scripts (`npm run seed`, `npm run seed:uat`):

| Script | Content |
|---|---|
| `admin.seed.js` | First admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` env (status `approved`) |
| `subjects.seed.js` | Starter subject taxonomy (Leadership, Data Analytics, Communication, Cyber Security, Project Management, Cloud Fundamentals) |
| `uat.seed.js` (`SEED_ENV=uat`) | Idempotent UAT dataset: approved trainer & trainee, published course, completed enrollment, questionnaire + questions, submitted attempt, and issued certificate with reconciled counters |

---

## 12. Migrations & Schema Evolution

- Configured via `server/migrate-mongo-config.js` with migration modules in `server/migrations/` (`YYYYMMDDHHmmss-description.js`, exporting `up(db)` and `down(db)`), executed via `server/src/scripts/migrate.js` (`npm run migrate:status|up|down`) using the `changelog` collection.
- Initial Phase 5/6 index migration: `20261208000100-phase5-m2-indexes.js` (compound & unique indexes for `attempts`, `questions`, `enrollments`, and `certificates`).
- Run `npm run verify:integrity` (`server/src/scripts/verify-data-integrity.js`) after migrations or imports to detect orphaned references and counter drift.
- Additive changes (new optional field) need no migration; code treats missing values as defaults.
- Breaking changes follow expand → migrate → contract: add new field, backfill, switch reads, then remove the old field in a later release.
- Index changes are applied via migrations (`autoIndex: false` in production).

---

## 13. Capacity & Sizing Estimates (v1, 1,000 users)

| Collection | Approx. docs / year | Avg size | Notes |
|---|---|---|---|
| users / profiles | 1,000 / 1,000 | 1 KB / 4 KB | |
| courses / enrollments | 100 / 5,000 | 2 KB / 0.5 KB | |
| questionnaires / questions | 400 / 8,000 | 1 KB / 1 KB | |
| attempts | 20,000 | 3 KB | largest growth; index-driven access |
| library_items | 1,000 | 1 KB metadata | binaries live in object storage |
| feedback | 5,000 | 0.5 KB | |
| audit_logs / notifications | 50,000 / 200,000 | 0.5 KB | TTL / archival |

Total database size remains well under 1 GB in year one; a single replica set is sufficient. Revisit sharding only if `attempts` exceeds ~100M documents.
