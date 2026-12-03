# PRD.md — Capacity Connect

**Digital Capacity Building and Learning Management Portal**
Problem Statement ID: 26075 · Version 1.0 · Status: Draft for build

---

## 1. Purpose

Capacity Connect is a centralized web platform that supports organizational training, competency development, and knowledge sharing. It connects **Trainees**, **Trainers**, and **Admins** in one secure, responsive portal covering profiles, courses, learning resources, MCQ assessments, feedback, certification, and competency mapping.

## 2. Problem and Opportunity

Organizations typically track training through spreadsheets, emails, and scattered file shares. This causes:
- No single view of who has trained in what, or who is qualified to train.
- Learning material that is hard to find and unversioned.
- No structured assessment, feedback, or certification record.
- Weak visibility for leadership into participation and outcomes.

Capacity Connect replaces this with one auditable, role-based system.

## 3. Goals and Success Metrics

| Goal | Metric | Target (6 months) |
|---|---|---|
| Centralize training | % of trainings run through portal | ≥ 90% |
| Drive participation | Active trainees / registered trainees (monthly) | ≥ 60% |
| Measure learning | Assessment completion rate before deadline | ≥ 80% |
| Improve quality | Average course feedback rating | ≥ 4.0 / 5 |
| Operational efficiency | Median time to approve a new user | < 24 h |
| Reliability | Uptime / p95 API latency | 99.5% / < 500 ms |

**Non-goals (v1):** live video conferencing, payments, SCORM packaging, native mobile apps, open public registration without approval.

## 4. Users and Personas

| Persona | Description | Needs |
|---|---|---|
| **Trainee – Anita** | Mid-level staff member upgrading skills | Build a profile, find relevant courses, take tests, collect certificates, give feedback |
| **Trainer – Rahul** | Subject expert who delivers training | Share recordings/slides, create timed MCQ tests, see who participates and how they perform |
| **Admin – Meera** | Training department head | Approve users, oversee all activity, publish news, find the right trainer for a subject |

## 5. Scope Overview

```
Public Home ── Auth ── Trainee Module ── Trainer Module ── Admin Module ── Competency Mapping
```

---

## 6. Functional Requirements

Priority: **P0** = must-have for MVP, **P1** = should-have, **P2** = nice-to-have.

### 6.1 Authentication and Account Management

| ID | Requirement | Priority |
|---|---|---|
| AUTH-1 | Users can sign up with name, email, password, organization, and requested role (Trainee or Trainer). Admin accounts are created only by seed/admin. | P0 |
| AUTH-2 | New accounts are `pending` and cannot log in until Admin approval; users see a clear status message. | P0 |
| AUTH-3 | Login with email + password; JWT access token and rotating refresh token. | P0 |
| AUTH-4 | Role-based redirect and route protection (Trainee/Trainer/Admin). | P0 |
| AUTH-5 | Forgot/reset password via emailed time-limited link. | P0 |
| AUTH-6 | Change password; logout (revokes refresh token). | P0 |
| AUTH-7 | Account lockout / throttling after repeated failed logins. | P1 |
| AUTH-8 | Email verification at signup. | P1 |

**Acceptance (AUTH-2):** Given a pending user, when they submit valid credentials, then login is rejected with code `ACCOUNT_PENDING` and no token is issued.

### 6.2 Trainee Module

| ID | Requirement | Priority |
|---|---|---|
| TRN-1 | Create/edit professional profile: qualifications, work experience, interests, skills (with level), and certificates (title, issuer, date, file upload). | P0 |
| TRN-2 | Browse and search course catalog by subject, level, trainer, and keyword. | P0 |
| TRN-3 | Enroll in / drop a published course (subject to capacity and dates). | P0 |
| TRN-4 | "My Learning" dashboard: enrolled courses, progress, upcoming deadlines, results. | P0 |
| TRN-5 | Access learning resources (recorded lectures, presentations, study material) for enrolled courses and the shared trainer library. | P0 |
| TRN-6 | View and attempt subject-wise MCQ assessments within the open window and time limit; submit and see score (and explanations when the trainer allows). | P0 |
| TRN-7 | Provide feedback (1–5 rating + comment, optional anonymity) on courses, trainers, and content. | P0 |
| TRN-8 | View and download earned certificates; verify certificate by code. | P1 |
| TRN-9 | In-app notifications for approvals, new content, upcoming deadlines. | P1 |
| TRN-10 | Mark resources as completed to update progress. | P1 |

**Acceptance (TRN-6):**
- A trainee cannot start an assessment before `opensAt`, after `deadline`, beyond `maxAttempts`, or without enrollment.
- Correct answers are never present in the question payload sent before submission.
- Submission after the allotted time (plus grace) is rejected or auto-graded per configuration.

### 6.3 Trainer Module

| ID | Requirement | Priority |
|---|---|---|
| TRR-1 | Manage own profile: qualifications, experience, expertise areas, bio, photo. | P0 |
| TRR-2 | Create questionnaires (MCQ) for a subject/course with title, instructions, duration, marks, pass mark, open date, **deadline**, attempt limit. | P0 |
| TRR-3 | Add, edit, reorder, delete questions; single- or multi-correct options; marks and explanation per question. Bulk import via CSV. | P0 (CSV: P1) |
| TRR-4 | Publish / close / duplicate questionnaires. | P0 |
| TRR-5 | Monitor participation: enrolled vs. attempted vs. not-attempted, per questionnaire/course. | P0 |
| TRR-6 | Monitor performance: score distribution, average, pass rate, per-question difficulty (percent correct), individual trainee results; export CSV. | P0 |
| TRR-7 | Upload recorded lectures, presentations, study materials to the **Trainer Library** with title, description, subject, tags, visibility. | P0 |
| TRR-8 | Edit/delete own library items; see views/download counts. | P0 |
| TRR-9 | View feedback received on own courses/content (anonymous feedback shown without identity). | P1 |
| TRR-10 | Declare competencies (subjects, proficiency) for admin verification. | P1 |

### 6.4 Admin Module

| ID | Requirement | Priority |
|---|---|---|
| ADM-1 | View pending registrations; approve or reject (with reason). | P0 |
| ADM-2 | Manage users: search, filter, change role, suspend/reactivate, reset password trigger. | P0 |
| ADM-3 | Manage subjects and courses (CRUD, assign trainers, publish/archive). | P0 |
| ADM-4 | Dashboard with statistics: users by role/status, courses, enrollments, assessments conducted, participation rate, certifications issued, top courses, feedback averages; date-range filter and charts. | P0 |
| ADM-5 | Publish **notifications, announcements, achievements, and newly added learning content** to the public homepage with title, body, image, link, pin, publish/expiry dates. | P0 |
| ADM-6 | Auto-suggest "new content" entries when trainers upload library items (admin can approve to feature). | P2 |
| ADM-7 | Audit log of admin actions. | P1 |
| ADM-8 | Export reports (CSV/PDF) for enrollments, assessments, certifications. | P1 |
| ADM-9 | Moderate library content and feedback (hide/remove). | P1 |

### 6.5 Competency Mapping

| ID | Requirement | Priority |
|---|---|---|
| CMP-1 | Maintain a **subject ↔ trainer competency** record (proficiency 1–5, experience, certifications). | P0 |
| CMP-2 | Admin can search "who can train subject X?" and get ranked suggestions using proficiency, experience, ratings, and verification. | P0 |
| CMP-3 | Competency matrix view (trainers × subjects) highlighting coverage gaps. | P1 |
| CMP-4 | Trainee skills (from profile) mapped to subjects to recommend courses. | P2 |

### 6.6 Public Homepage

| ID | Requirement | Priority |
|---|---|---|
| HOME-1 | Show pinned and latest announcements, notifications, achievements, and new content. | P0 |
| HOME-2 | Highlight featured courses and key platform stats. | P1 |
| HOME-3 | Login/Signup call-to-action; responsive and accessible. | P0 |

### 6.7 Certification

| ID | Requirement | Priority |
|---|---|---|
| CRT-1 | Auto-issue certificate (PDF with unique number and QR/verification code) when course completion criteria are met. | P1 |
| CRT-2 | Public verification page by certificate code. | P2 |

---

## 7. Key User Stories

1. *As a new trainee*, I sign up and am told my account awaits approval, so I know what to expect.
2. *As an admin*, I approve a trainer and assign them a role, so they can start contributing.
3. *As a trainee*, I enroll in a course, watch the recording, and take the MCQ test before its deadline.
4. *As a trainer*, I create a 20-question test with a Friday 5 PM deadline and see who hasn't attempted it.
5. *As an admin*, I search subject "Data Analytics" and see the best-matched trainers.
6. *As an admin*, I post an achievement that appears on the homepage immediately.
7. *As a trainee*, I leave anonymous feedback on a course.

## 8. Main User Flows

```mermaid
flowchart LR
  S[Signup] --> P[Pending] --> A{Admin approves?}
  A -- No --> R[Rejected + reason email]
  A -- Yes --> L[Login] --> D[Role Dashboard]
  D --> T1[Trainee: Enroll → Learn → Assess → Feedback → Certificate]
  D --> T2[Trainer: Upload content → Create test → Monitor]
  D --> T3[Admin: Approve → Monitor → Announce → Map competency]
```

---

## 9. Non-Functional Requirements

| Category | Requirement |
|---|---|
| Security | RBAC, hashed passwords, HTTPS, input validation, rate limiting, secure file handling, audit logs, OWASP Top 10 mitigations |
| Performance | p95 API < 500 ms; dashboard load < 3 s; support 500 concurrent users in v1 |
| Scalability | Stateless API, horizontal scaling, CDN for media |
| Availability | 99.5% monthly uptime; daily backups, RPO ≤ 24 h, RTO ≤ 4 h |
| Usability | Mobile-first responsive UI; WCAG 2.1 AA; consistent navigation; clear error messages |
| Compatibility | Latest 2 versions of Chrome, Edge, Firefox, Safari; Android/iOS browsers |
| Maintainability | Modular code, ≥ 80% service-layer test coverage, lint + CI |
| Data | Soft delete for users/courses; retention policy configurable; GDPR-style export/delete of personal data on request |
| Localization | English v1; i18n-ready strings |
| File limits | Documents ≤ 50 MB, videos ≤ 1 GB (or external link/stream) |

## 10. Business Rules

1. Only `approved` users may authenticate.
2. Trainees access course resources only when enrolled; library items marked `all_trainees` are open to every approved trainee.
3. Trainers modify only their own questionnaires and library items; admins can modify any.
4. Assessment deadlines and time limits are enforced server-side.
5. Feedback is allowed only after enrollment; one entry per target per trainee.
6. A role change takes effect on the next token refresh and is audit-logged.
7. Certificates are issued only for `completed` enrollments meeting the pass criteria.

## 11. Assumptions and Dependencies

- Email service (SMTP/SendGrid) is available for notifications.
- Object storage (S3/Cloudinary) provisioned for media.
- Organization supplies initial subject taxonomy and first admin account.
- Video hosting is by file upload or external URL (YouTube-unlisted/Drive); no in-house transcoding in v1.

## 12. Release Plan

| Phase | Duration | Deliverables |
|---|---|---|
| **0 – Foundations** | Week 1 | Repo, CI, design system, DB setup, auth skeleton |
| **1 – Auth & Admin approval** | Week 2 | AUTH-1…6, ADM-1/2, role guards |
| **2 – Profiles & Courses** | Week 3 | TRN-1…4, ADM-3, subjects |
| **3 – Library & Resources** | Week 4 | TRR-7/8, TRN-5, homepage + ADM-5 |
| **4 – Assessments** | Weeks 5–6 | TRR-2…6, TRN-6, deadline jobs |
| **5 – Feedback, Competency, Dashboards** | Week 7 | TRN-7, CMP-1/2, ADM-4 |
| **6 – Hardening & Launch** | Week 8 | Certificates, security review, load test, docs, UAT |

**MVP = all P0 items.** P1 follow within the next iteration.

## 13. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Large video uploads slow/expensive | High | Direct-to-storage pre-signed uploads, size caps, external link option |
| Exam integrity (answer leakage) | High | Server-only answer keys, randomization, time-boxed attempts, audit |
| Admin approval bottleneck | Medium | Notifications, bulk approve, email-domain auto-suggest |
| Scope creep | Medium | Strict P0/P1/P2 gating |
| Data privacy | High | Minimal PII, RBAC, encrypted transport/storage |

## 14. Open Questions

1. Should trainees be able to self-select Trainer role at signup, or only Admin assign it? *(Default: request allowed; admin confirms.)*
2. Are assessments graded for certification only, or also stand-alone practice tests?
3. Is email-domain restriction (e.g., `@org.gov`) required?
4. Retention period for assessment attempts and feedback?

## 15. Glossary

**Questionnaire** – a set of MCQs for a subject/course with a deadline. **Trainer Library** – shared repository of lectures, slides, and materials. **Competency** – a trainer's verified proficiency in a subject.
