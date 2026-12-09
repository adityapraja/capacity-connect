# Client Migration Inventory (`client/` -> Next.js App Router)

Generated in **Phase M0** (`2026-12-09`) from `client/` (`0faa557`).

---

## 1. Baseline Metrics

- **Lint (`npm run lint`):** Pass (ESLint + Prettier)
- **Unit & Integration Tests (`npm test --workspace=client`):** 17 test files passed, **64 tests passed** (Vitest + RTL + MSW)
- **Production Build (`npm run build --workspace=client`):** Pass in `7.08s`, total `client/dist/` size `1.5 MB`
  - Key assets: `charts-vendor` (`444.29 kB` / `123.86 kB` gzip), `react-vendor` (`239.19 kB` / `79.28 kB` gzip), `index` (`157.08 kB` / `47.30 kB` gzip), `zod` (`44.05 kB`), `query-vendor` (`42.39 kB`), `index.css` (`36.98 kB` / `7.05 kB` gzip).
- **Playwright E2E (`e2e/m3-e2e.spec.js`):** 3 multi-role real-browser suites verified against Vite + MSW.

---

## 2. Environment Variables & Config

- `VITE_API_URL` (in `client/src/services/api.js`, fallback `http://localhost:5000/api/v1`) -> replaced by Next same-origin `/api/v1` proxy rewrite (`INTERNAL_API_URL` server-side + `NEXT_PUBLIC_APP_NAME` / `NEXT_PUBLIC_ENABLE_MSW`).
- `import.meta.env.DEV` (in `client/src/main.jsx`) -> replaced by `process.env.NODE_ENV === 'development'` & `process.env.NEXT_PUBLIC_ENABLE_MSW`.

---

## 3. Dependencies

- Runtime: `react@^18.3.1`, `react-dom@^18.3.1`, `@reduxjs/toolkit@^2.3.0`, `react-redux@^9.1.2`, `@tanstack/react-query@^5.59.0`, `axios@^1.7.7`, `react-hook-form@^7.92.0`, `@hookform/resolvers@^7.0.10`, `zod@^3.25.76`, `recharts@^3.11.3`, `lucide-react@^0.460.0`, `date-fns@^4.4.0`, `react-router-dom@^6.27.0` (removed in `web/`).
- Dev/Test: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`, `msw`, `tailwindcss@^3.4.15`, `postcss`, `autoprefixer`.
- Public assets (`client/public/`): `mockServiceWorker.js`, `robots.txt` (plus inline SVG favicon in `index.html`).

---

## 4. Complete Route Inventory (47 routes)

### Public (`PublicLayout`)
| Path | Component | Next App Router Target | Rendering |
|---|---|---|---|
| `/` | `HomePage` | `src/app/(public)/page.jsx` | SSR/ISR (`revalidate: 60`) |
| `/courses` | `CourseCatalogPage` | `src/app/(public)/courses/page.jsx` | SSR (`searchParams`) |
| `/courses/:id` | `CourseDetailPage` | `src/app/(public)/courses/[id]/page.jsx` | SSR/ISR + `generateMetadata` |
| `/help` | `HelpGuidePage` | `src/app/(public)/help/page.jsx` | SSR / Client shell |
| `/certificates/verify` | `CertificateVerificationPage` | `src/app/(public)/certificates/verify/page.jsx` | SSR (`no-store`) + Client form |
| `/certificates/verify/:code` | `CertificateVerificationPage` | `src/app/(public)/certificates/verify/[code]/page.jsx` | SSR (`no-store`) |

### Auth (`(auth)/`)
| Path | Component | Next App Router Target |
|---|---|---|
| `/login` | `LoginPage` | `src/app/(auth)/login/page.jsx` |
| `/signup` | `SignupPage` | `src/app/(auth)/signup/page.jsx` |
| `/pending-approval` | `PendingApprovalPage` | `src/app/(auth)/pending-approval/page.jsx` |
| `/forgot-password` | `ForgotPasswordPage` | `src/app/(auth)/forgot-password/page.jsx` |
| `/reset-password` | `ResetPasswordPage` | `src/app/(auth)/reset-password/page.jsx` |
| `/verify-email` | `VerifyEmailPage` | `src/app/(auth)/verify-email/page.jsx` |

### Shared Auth-Protected (`['trainee', 'trainer', 'admin']`)
| Path | Component | Next App Router Target |
|---|---|---|
| `/settings` | `AccountSettingsPage` | `src/app/(portal)/settings/page.jsx` |
| `/change-password` | `AccountSettingsPage` | `src/app/(portal)/change-password/page.jsx` |
| `/notifications` | `NotificationsPage` | `src/app/(portal)/notifications/page.jsx` |
| `/library` | `LibraryPage` | `src/app/(portal)/library/page.jsx` |
| `/profile` | `ProfileBuilderPage` | `src/app/(portal)/profile/page.jsx` |
| `/profiles/:userId` | `PublicProfilePage` | `src/app/(portal)/profiles/[userId]/page.jsx` |

### Trainee (`['trainee']`, `(trainee)/trainee/`)
- `/trainee/dashboard` (`TraineeDashboard`), `/trainee/profile` (`ProfileBuilderPage`), `/trainee/courses` (`CourseCatalogPage`), `/trainee/courses/:id` (`CourseDetailPage`), `/trainee/learning` (`MyLearning`), `/trainee/assessments` (`AssessmentList`), `/trainee/assessments/:id/attempt` (`AttemptScreen`), `/trainee/results` (`MyResultsPage`), `/trainee/results/:id` (`ResultPage`), `/trainee/feedback` (`FeedbackPage`), `/trainee/certificates` (`MyCertificatesPage`)

### Trainer (`['trainer']`, `(trainer)/trainer/`)
- `/trainer/dashboard` (`TrainerDashboard`), `/trainer/profile` (`ProfileBuilderPage`), `/trainer/competency` (`TrainerCompetencyPage`), `/trainer/questionnaires` (`QuestionnaireList`), `/trainer/questionnaires/create` (`QuestionnaireBuilder`), `/trainer/questionnaires/:id` (`QuestionnaireBuilder`), `/trainer/questionnaires/:id/edit` (`QuestionnaireBuilder`), `/trainer/questionnaires/:id/participation` (`ParticipationPage`), `/trainer/questionnaires/:id/performance` (`PerformancePage`), `/trainer/library` (`LibraryPage`), `/trainer/feedback` (`TrainerFeedbackPage`)

### Admin (`['admin']`, `(admin)/admin/`)
- `/admin/dashboard` (`AdminDashboardPage`), `/admin/users` (`UserManagementPage`), `/admin/users/pending` (`PendingApprovalsPage`), `/admin/subjects` (`SubjectsManagerPage`), `/admin/courses` (`CoursesManagerPage`), `/admin/competency` (`CompetencyMatrixPage`), `/admin/announcements` (`AnnouncementsManagerPage`), `/admin/moderation` (`ModerationPage`), `/admin/analytics` (`AdminDashboardPage`), `/admin/audit-logs` (`AuditLogViewerPage`)

### System / Errors
- `/500` (`ServerErrorPage`), `*` (`NotFoundPage` -> `app/not-found.jsx`), `errorElement` (`ServerErrorPage` -> `app/error.jsx`).

---

## 5. Layouts, Shared Components, Store & Mocks

- **Layouts (`client/src/layouts/`):** `PublicLayout.jsx`, `DashboardLayout.jsx`, `navConfig.js`.
- **Shared Components (`client/src/components/`):** `Badge`, `Button`, `Card`, `EmptyState`, `FileUpload`, `Input`, `Modal`, `Pagination`, `Progress`, `ProgressBar`, `ProtectedRoute`, `Select`, `Skeleton`, `Table`, `Toast`, `a11y/SkipLink`, `charts/ChartCard`.
- **Features (21 modules under `client/src/features/`):** `admin-analytics`, `admin-users`, `announcements`, `attempts`, `audit`, `auth`, `certificates`, `competency`, `courses`, `errors`, `feedback`, `help`, `home`, `library`, `notifications`, `profile`, `questionnaires`, `subjects`, `trainer-monitoring`, `ui`, `uploads`.
- **State (`client/src/app/store.js`, `authSlice.js`, `uiSlice.js`):** In-memory Redux access token (`cc_csrf` cookie + `X-CSRF-Token` refresh flow in `services/api.js`), React Query `staleTime: 5m`.
- **MSW (`client/src/mocks/`):** `browser.js`, `server.js`, `handlers.js` (`1,267` lines covering all modules), `data.js`.
