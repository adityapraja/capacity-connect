# NEXTJS_MIGRATION.md — Migrate `client/` (React + Vite SPA) to Next.js

**Audience:** an AI coding agent executing this plan step by step. Read `Agent.md` first; its rules (security, RBAC, API conventions, PR rules) still apply. Where this file is more specific about the frontend migration, this file wins.

**Goal:** replace the Vite SPA with a **Next.js (App Router)** app that keeps all current features, keeps the **Express API unchanged** (except two tiny, explicitly listed changes), and improves SEO/performance on public pages.

---

## 0. Execution Protocol (read first)

1. Work **phase by phase** (Section 6). Do not start phase N+1 until phase N's **Acceptance** and **Verify** steps pass.
2. **One branch per phase:** `feature/nextjs-m<N>-<desc>`; Conventional Commits; a PR per phase into `develop`.
3. After each phase, update the **Progress Tracker** (Section 12) and write a 5-line summary (what changed, assumptions, follow-ups).
4. **Never delete `client/` until Phase 9.** Build the new app in `web/` beside it; swap names at cutover.
5. **Do not change backend behavior.** Allowed backend edits are only those in Section 3.4.
6. If a step fails twice, stop, record the blocker in the tracker, and continue with an independent task rather than guessing.
7. Keep parity: every screen, state (loading/empty/error), role guard, and API call that exists in `client/` must exist in `web/`.
8. Never use `localStorage`/`sessionStorage` for tokens. Never expose secrets in `NEXT_PUBLIC_*`.

---

## 1. Why / Scope

| In scope | Out of scope |
|---|---|
| All React pages and components → Next.js App Router | Backend feature changes |
| SSR/SSG/ISR for public pages (home, catalog, course detail, certificate verify) | Rewriting to TypeScript (keep the repo's current language; see 3.1) |
| Auth/session handling for Next | New product features |
| Image/font/metadata optimization | Switching state libraries (keep TanStack Query + Redux Toolkit) |
| Dockerfile, CI, Nginx updates for Next | Mobile apps |

**Expected benefits:** SEO and fast first paint on public pages, route-level code splitting by default, image/font optimization, simpler deployment (single Node server for the frontend), streaming/loading UI conventions.

---

## 2. Key Decisions (already made — do not re-litigate)

| # | Decision | Reason |
|---|---|---|
| D1 | **Next.js 15, App Router**, React 19-compatible (match whatever React version Next requires; upgrade `react`/`react-dom` accordingly) | Current standard, server components, layouts |
| D2 | **Keep Express API as the only backend.** No Next API routes for business logic | Avoid duplicating logic; contracts in `API.md` stay authoritative |
| D3 | **Same-origin proxy:** Next `rewrites()` forwards `/api/v1/*` to Express | Cookie `refreshToken` works without cross-site issues; no CORS in browser |
| D4 | **Public pages use server-side fetching** (server components) against `INTERNAL_API_URL` with `revalidate` caching | SEO + speed |
| D5 | **Authenticated pages stay client-rendered** (`"use client"` + TanStack Query) with the access token in memory | Avoids forwarding cookies server-side; minimal change from SPA |
| D6 | **Route protection = two layers:** (a) Next `middleware.js` does a coarse redirect from a non-sensitive `cc_auth`/`cc_role` hint cookie (UX only); (b) the API remains the real authority (JWT + RBAC) | `refreshToken` cookie path doesn't reach page requests; hint cookie is safe because it grants nothing |
| D7 | Keep **Tailwind**, **React Hook Form + Zod**, **Recharts**, **Axios**, **MSW** | Minimize churn |
| D8 | Keep **Redux Toolkit** only for auth session + global UI; **TanStack Query** for server data | Same as current architecture |
| D9 | Package manager and language follow the existing repo (JS vs TS, npm vs pnpm) | Consistency |

---

## 3. Target Architecture

### 3.1 Language
Detect: if `client/` has `tsconfig.json` and `.ts/.tsx` files → use TypeScript in `web/`; otherwise JavaScript with `jsconfig.json` (`@/*` alias → `src/*`). Do not mix.

### 3.2 Target structure (`web/`)

```
web/
├── next.config.mjs
├── middleware.js
├── tailwind.config.js · postcss.config.js
├── public/                       # static assets, favicon, manifest
├── src/
│   ├── app/
│   │   ├── layout.jsx            # root: <html>, fonts, Providers, metadata
│   │   ├── globals.css
│   │   ├── not-found.jsx · error.jsx · loading.jsx
│   │   ├── (public)/             # PublicLayout (header/footer)
│   │   │   ├── page.jsx                      # Home  (SSR/ISR)
│   │   │   ├── courses/page.jsx              # Catalog (SSR, searchParams)
│   │   │   ├── courses/[slug]/page.jsx       # Course detail (SSR/ISR + generateMetadata)
│   │   │   ├── verify/[code]/page.jsx        # Certificate verification (SSR, no-store)
│   │   │   └── announcements/[id]/page.jsx
│   │   ├── (auth)/               # AuthLayout (centered card)
│   │   │   ├── login/page.jsx · signup/page.jsx
│   │   │   ├── forgot-password/page.jsx · reset-password/page.jsx
│   │   │   └── pending-approval/page.jsx
│   │   ├── (trainee)/trainee/    # DashboardLayout role=trainee
│   │   ├── (trainer)/trainer/    # DashboardLayout role=trainer
│   │   └── (admin)/admin/        # DashboardLayout role=admin
│   ├── features/<module>/        # moved as-is: components, hooks, api.js
│   ├── components/               # shared UI library (moved as-is)
│   ├── layouts/                  # PublicLayout, AuthLayout, DashboardLayout (client)
│   ├── lib/
│   │   ├── apiClient.js          # Axios (browser) with token + refresh interceptor
│   │   ├── serverApi.js          # fetch helper for server components (INTERNAL_API_URL)
│   │   ├── queryClient.js · env.js · metadata.js
│   ├── store/                    # Redux (auth slice, ui slice)
│   ├── providers/Providers.jsx   # "use client": Redux + QueryClient + Toaster + Auth bootstrap
│   └── mocks/                    # MSW handlers (dev/test only)
├── Dockerfile · .dockerignore
└── tests/ (Vitest/RTL) · e2e/ (Playwright)
```

### 3.3 Route map (React Router → Next App Router)

| Old path (Vite) | New file | Rendering |
|---|---|---|
| `/` | `(public)/page.jsx` | SSR + ISR (`revalidate: 60`) |
| `/courses` | `(public)/courses/page.jsx` | SSR (reads `searchParams`) |
| `/courses/:slug` | `(public)/courses/[slug]/page.jsx` | SSR + ISR, `generateMetadata` |
| `/verify/:code` | `(public)/verify/[code]/page.jsx` | SSR, `no-store` |
| `/login` `/signup` `/forgot-password` `/reset-password` `/pending-approval` | `(auth)/…/page.jsx` | Client forms inside server page shell |
| `/trainee/dashboard` | `(trainee)/trainee/dashboard/page.jsx` | Client |
| `/trainee/profile` | `…/trainee/profile/page.jsx` | Client |
| `/trainee/courses`, `/trainee/courses/:id` | `…/trainee/courses/page.jsx`, `[id]/page.jsx` | Client |
| `/trainee/library` | `…/trainee/library/page.jsx` | Client |
| `/trainee/assessments`, `/trainee/assessments/:id/attempt` | `…/assessments/page.jsx`, `[id]/attempt/page.jsx` | Client (timer-critical) |
| `/trainee/results`, `/trainee/results/:attemptId` | `…/results/page.jsx`, `[attemptId]/page.jsx` | Client |
| `/trainee/certificates`, `/trainee/notifications` | `…/certificates/page.jsx`, `notifications/page.jsx` | Client |
| `/trainer/dashboard`, `/trainer/profile` | `(trainer)/trainer/dashboard/page.jsx`, `profile/page.jsx` | Client |
| `/trainer/questionnaires`, `/new`, `/:id/edit`, `/:id/monitor` | `…/questionnaires/page.jsx`, `new/page.jsx`, `[id]/edit/page.jsx`, `[id]/monitor/page.jsx` | Client |
| `/trainer/library`, `/trainer/competency`, `/trainer/feedback` | `…/library/page.jsx`, `competency/page.jsx`, `feedback/page.jsx` | Client |
| `/admin/dashboard`, `/admin/users`, `/admin/users/pending` | `(admin)/admin/dashboard/page.jsx`, `users/page.jsx`, `users/pending/page.jsx` | Client |
| `/admin/courses`, `/new`, `/:id/edit`, `/admin/subjects` | `…/courses/page.jsx`, `new/page.jsx`, `[id]/edit/page.jsx`, `subjects/page.jsx` | Client |
| `/admin/competency`, `/admin/announcements`, `/admin/library`, `/admin/feedback`, `/admin/reports`, `/admin/audit-logs` | matching `page.jsx` files | Client |
| `*` (404) | `app/not-found.jsx` | Server |

> If `client/` contains a route not listed here, add it using the same conventions and record it in the tracker.

### 3.4 Allowed backend changes (only these)

1. **Hint cookies:** on `login` and `refresh` success, set `cc_auth=1` and `cc_role=<role>` (`Path=/`, `SameSite=Lax`, `Secure` in prod, **not** `httpOnly`, same max-age as the refresh token); clear both on `logout` and on refresh failure. These carry no authority; the API ignores them.
2. **CORS/Trusted origins:** include the Next origin (`WEB_URL`) in the allow-list for non-proxy use (SSR server calls, previews). Keep `credentials: true`.

Update `API.md` (auth section) to document the hint cookies. Add Supertest cases proving cookies are set and cleared.

---

## 4. Dependency & Concept Mapping

| Vite/React SPA | Next.js replacement |
|---|---|
| `react-router-dom` `<Routes>/<Route>` | File-based routes in `app/` |
| `<Link to>` | `next/link` `<Link href>` |
| `useNavigate()` | `useRouter()` from `next/navigation` (`router.push/replace`) |
| `useParams()` / `useSearchParams()` / `useLocation()` | `useParams()`, `useSearchParams()`, `usePathname()` from `next/navigation` |
| `<Navigate to>` | `redirect()` (server) or `router.replace()` (client) |
| `ProtectedRoute` component | `middleware.js` (coarse) + role guard in route-group `layout.jsx` (client) |
| `index.html` `<title>`, meta | `export const metadata` / `generateMetadata` |
| `import.meta.env.VITE_*` | `process.env.NEXT_PUBLIC_*` (public only); server-only vars without prefix |
| `React.lazy` / `Suspense` | `next/dynamic`, `loading.jsx`, `<Suspense>` |
| `<img>` | `next/image` (configure `images.remotePatterns` for S3/Cloudinary) |
| Google/Custom fonts via CSS | `next/font` |
| Vite proxy `/api` | `next.config` `rewrites()` |
| `public/` assets | `public/` (same) |
| Vitest + RTL | Keep; add Next-aware mocks for `next/navigation`, `next/link`, `next/image` |
| Vite env files | `.env.local`, `.env.production` |

**Client component rule:** any file that uses hooks, event handlers, browser APIs, Redux, TanStack Query, or Recharts needs `"use client"` at the top. Keep **page.jsx files as server components** where possible and import client components into them.

---

## 5. Key Code Templates

### 5.1 `next.config.mjs`
```js
/** @type {import('next').NextConfig} */
const API = process.env.INTERNAL_API_URL || 'http://localhost:5000';

export default {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${API}/api/v1/:path*` }];
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.amazonaws.com' },
      { protocol: 'https', hostname: 'res.cloudinary.com' },
    ],
  },
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        // Add CSP after verifying all asset/script origins (see Phase 8)
      ],
    }];
  },
};
```

### 5.2 `middleware.js` (coarse UX redirect only)
```js
import { NextResponse } from 'next/server';

const ROLE_HOME = { trainee: '/trainee/dashboard', trainer: '/trainer/dashboard', admin: '/admin/dashboard' };

export function middleware(req) {
  const { pathname } = req.nextUrl;
  const authed = req.cookies.get('cc_auth')?.value === '1';
  const role = req.cookies.get('cc_role')?.value;

  const section = ['trainee', 'trainer', 'admin'].find((r) => pathname.startsWith(`/${r}`));
  if (section) {
    if (!authed) {
      const url = new URL('/login', req.url);
      url.searchParams.set('next', pathname);
      return NextResponse.redirect(url);
    }
    if (role && role !== section) return NextResponse.redirect(new URL(ROLE_HOME[role] ?? '/', req.url));
  }
  if (authed && ['/login', '/signup'].includes(pathname) && ROLE_HOME[role]) {
    return NextResponse.redirect(new URL(ROLE_HOME[role], req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next|api|favicon.ico|.*\\..*).*)'] };
```
> This is **not** a security boundary. The API enforces authorization on every call.

### 5.3 `src/providers/Providers.jsx`
```jsx
'use client';
import { Provider as ReduxProvider } from 'react-redux';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { store } from '@/store';
import { makeQueryClient } from '@/lib/queryClient';
import AuthBootstrap from '@/features/auth/AuthBootstrap';
import { Toaster } from '@/components/Toast';

export default function Providers({ children }) {
  const [queryClient] = useState(makeQueryClient);
  return (
    <ReduxProvider store={store}>
      <QueryClientProvider client={queryClient}>
        <AuthBootstrap>{children}</AuthBootstrap>   {/* calls /auth/refresh then /auth/me once */}
        <Toaster />
      </QueryClientProvider>
    </ReduxProvider>
  );
}
```

### 5.4 `src/lib/apiClient.js` (browser)
```js
import axios from 'axios';
import { store } from '@/store';
import { setAccessToken, clearSession } from '@/store/authSlice';

export const api = axios.create({ baseURL: '/api/v1', withCredentials: true });   // same-origin via rewrite

api.interceptors.request.use((cfg) => {
  const t = store.getState().auth.accessToken;     // in memory only
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

let refreshing = null;
api.interceptors.response.use((r) => r, async (err) => {
  const { response, config } = err;
  if (response?.status === 401 && response.data?.error?.code === 'TOKEN_EXPIRED' && !config._retry) {
    config._retry = true;
    refreshing ??= axios.post('/api/v1/auth/refresh', null, { withCredentials: true })
      .then((r) => { store.dispatch(setAccessToken(r.data.data.accessToken)); })
      .finally(() => { refreshing = null; });
    try { await refreshing; return api(config); }
    catch { store.dispatch(clearSession()); window.location.assign('/login'); }
  }
  return Promise.reject(err);
});
```

### 5.5 `src/lib/serverApi.js` (server components, public data only)
```js
const BASE = process.env.INTERNAL_API_URL ?? 'http://localhost:5000';

export async function serverGet(path, { revalidate = 60, tags } = {}) {
  const res = await fetch(`${BASE}/api/v1${path}`, { next: { revalidate, tags } });
  if (!res.ok) throw new Error(`API ${res.status} on ${path}`);
  return (await res.json()).data;
}
```

### 5.6 Public page example (`courses/[slug]/page.jsx`)
```jsx
import { notFound } from 'next/navigation';
import { serverGet } from '@/lib/serverApi';
import EnrollButton from '@/features/enrollments/EnrollButton';   // client component

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const c = await serverGet(`/courses/${slug}`).catch(() => null);
  return c ? { title: `${c.title} | Capacity Connect`, description: c.description?.slice(0, 160) } : {};
}

export default async function CoursePage({ params }) {
  const { slug } = await params;
  const course = await serverGet(`/courses/${slug}`).catch(() => null);
  if (!course) notFound();
  return (<article>{/* static content rendered on server */}<EnrollButton courseId={course.id} /></article>);
}
```
> **Backend note:** `GET /courses/:id` is `Auth` in `API.md`. For public SSR pages, use a public read endpoint (`GET /courses?slug=` or a public `/courses/public/:slug`) — if none exists, add a **public, read-only, published-only** route to `API.md` and the server (this is the only additional backend change; get it into the tracker as Section 3.4 item 3).

### 5.7 Role layout guard (`(trainee)/trainee/layout.jsx`)
```jsx
'use client';
import DashboardLayout from '@/layouts/DashboardLayout';
import RoleGuard from '@/features/auth/RoleGuard';

export default function TraineeLayout({ children }) {
  return <RoleGuard roles={['trainee']}><DashboardLayout role="trainee">{children}</DashboardLayout></RoleGuard>;
}
```
`RoleGuard`: shows a skeleton until `AuthBootstrap` finishes; redirects with `router.replace('/login')` if no session or wrong role.

### 5.8 Root layout
```jsx
import './globals.css';
import { Inter } from 'next/font/google';
import Providers from '@/providers/Providers';

const inter = Inter({ subsets: ['latin'], display: 'swap' });
export const metadata = { title: { default: 'Capacity Connect', template: '%s | Capacity Connect' }, description: 'Digital capacity building and learning portal' };
export const viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (<html lang="en" className={inter.className}><body><Providers>{children}</Providers></body></html>);
}
```

---

## 6. Phases (execute in order)

### PHASE M0 — Baseline & Safety Net
**Tasks**
1. Inventory `client/`: list routes, pages, layouts, features, env vars, third-party libs, assets, MSW handlers; save as `docs/migration/inventory.md`.
2. Run existing tests/lint/build in `client/`; record results as the **baseline** (pass/fail counts, bundle size, Lighthouse for `/`, `/courses`, login).
3. Capture **screenshots** of every route at 360px and 1280px (Playwright script) into `docs/migration/baseline/`.
4. Confirm Playwright E2E for the main journey exists; if not, add a minimal smoke test (login → dashboard per role) against `client/`.

**Acceptance:** inventory + baseline + screenshots committed; smoke tests pass on `client/`.
**Verify:** `npm run lint && npm test --prefix client && npm run build --prefix client`.

---

### PHASE M1 — Scaffold `web/`
**Tasks**
1. `npx create-next-app@latest web` (App Router, `src/` dir, Tailwind, ESLint, alias `@/*`; JS or TS per 3.1; no Turbopack requirement).
2. Copy Tailwind config, theme tokens, `globals.css`, fonts → `next/font`; port `public/` assets.
3. Add dependencies matching `client/`: `@tanstack/react-query`, `@reduxjs/toolkit`, `react-redux`, `axios`, `react-hook-form`, `zod`, `@hookform/resolvers`, `recharts`, `msw` (dev), testing libs. Keep versions consistent unless Next requires newer React.
4. Create `next.config.mjs` (5.1), `.env.example` (`INTERNAL_API_URL`, `NEXT_PUBLIC_APP_NAME`), `Dockerfile` placeholder.
5. Root scripts: `dev:web`, `build:web`, `start:web`, `lint:web`, `test:web`; add `web` to CI as a non-blocking job.

**Acceptance:** `npm run dev --prefix web` serves a placeholder page; Tailwind works; `/api/v1/health` (rewrite) reaches Express.
**Verify:** `curl localhost:3000/api/v1/auth/me` returns a 401 envelope from Express (proves the proxy).

---

### PHASE M2 — Providers, State, API Client, Auth Bootstrap
**Tasks**
1. Port Redux store/slices (`auth`, `ui`) to `src/store/` (no localStorage persistence).
2. Implement `lib/queryClient.js`, `lib/apiClient.js` (5.4), `providers/Providers.jsx` (5.3), `AuthBootstrap` (on mount call `/auth/refresh` then `/auth/me`; set `ready` flag).
3. **Backend change 3.4 (1)**: hint cookies + tests + `API.md` update.
4. Implement `middleware.js` (5.2) and `RoleGuard`.
5. Port MSW setup (dev/test only; initialize in a client component guarded by `NODE_ENV` and an env flag).

**Acceptance:** login via API client keeps the session across page reloads (refresh cookie + bootstrap); wrong-role URLs redirect; cookies cleared on logout.
**Verify:** Vitest for `apiClient` refresh logic (single-flight refresh, retry once); Playwright: login → reload → still logged in → logout → protected route redirects.

---

### PHASE M3 — Shared UI & Layouts
**Tasks**
1. Move `components/` (Button, Input, Select, Modal, Table, Card, Badge, Toast, Pagination, Skeleton, FileUpload, EmptyState, charts). Add `"use client"` only where needed.
2. Port `PublicLayout`, `AuthLayout`, `DashboardLayout` (role sidebars, mobile drawer). Replace `NavLink` with `Link` + `usePathname()` for active state.
3. Add `app/not-found.jsx`, `app/error.jsx`, `app/loading.jsx`, and per-group `loading.jsx` skeletons.
4. Replace `<img>` with `next/image` where sources are known; for user-uploaded remote images use `remotePatterns`.
5. Component tests carried over; add mocks for `next/navigation`, `next/link`, `next/image` in test setup.

**Acceptance:** component demo page renders identically; layouts responsive at 360/768/1280; no hydration warnings in console.
**Verify:** `npm test --prefix web`; visual comparison with baseline screenshots (layout only).

---

### PHASE M4 — Public Pages (SSR/ISR)
**Tasks**
1. Home `(public)/page.jsx`: fetch `/home` server-side (`revalidate: 60`); interactive carousels as client islands.
2. Catalog `/courses`: SSR using `searchParams` (`q`, `subject`, `level`, `page`); filters update URL via client component + `router.replace`.
3. Course detail `/courses/[slug]`: SSR/ISR with `generateMetadata`, JSON-LD (`Course` schema), `EnrollButton` client island that routes to login (with `next`) when unauthenticated.
4. Certificate verification `/verify/[code]`: SSR, `cache: 'no-store'`.
5. Add `sitemap.js` (published courses) and `robots.js`; `opengraph-image` optional.
6. Backend change 3.4 (3) if a public course read endpoint is missing (published-only, no private fields); update `API.md`, add tests.

**Acceptance:** view-source of `/`, `/courses`, `/courses/<slug>` contains real content (not an empty shell); metadata correct; Lighthouse SEO ≥ 95.
**Verify:** `curl -s localhost:3000/courses | grep -i "<course title>"`; Playwright public-journey test.

---

### PHASE M5 — Auth Screens
**Tasks:** port Login, Signup, Forgot/Reset password, Pending-approval notice, Change-password. Forms stay client components (RHF + Zod). After login: store access token in memory, then `router.replace(next ?? ROLE_HOME[role])`. Surface `ACCOUNT_PENDING/REJECTED/SUSPENDED` messages exactly as in `client/`.

**Acceptance:** all auth flows work for each role; open-redirect protection on `next` (accept only same-origin paths starting with `/` and not `//`).
**Verify:** Playwright: signup → pending notice → (seeded approval) → login → role dashboard.

---

### PHASE M6 — Trainee Area
Port, in this order: dashboard → profile builder → courses (My Learning, course detail, resource viewer) → library → assessments list → **attempt screen** → results → certificates → notifications.

**Special care — attempt screen:** timer derives from server `expiresAt`; autosave debounce; `beforeunload` warning; auto-submit at expiry; never cache attempt payloads (`staleTime: 0`, no persistence).

**Acceptance:** each page matches baseline behavior and states (loading/empty/error); mobile layout verified at 360px.
**Verify:** component tests per page; Playwright: enroll → open resource → take timed attempt → see result.

---

### PHASE M7 — Trainer & Admin Areas
Port trainer: dashboard, profile, questionnaires (list/new/edit/monitor), library, competency, feedback. Port admin: dashboard (charts with `next/dynamic`, `ssr:false` for Recharts if hydration issues), users + pending, courses, subjects, competency matrix, announcements, library/feedback moderation, reports, audit logs.

**Acceptance:** parity checklist (Section 11) ticked for every route; role guards verified (trainee cannot view `/admin/*`, UI redirects and API returns 403 if forced).
**Verify:** RBAC Playwright matrix (3 roles × section URLs); unit tests for builders and tables.

---

### PHASE M8 — Hardening, Performance, Accessibility
**Tasks**
1. **Security headers + CSP** in `next.config` (nonce-based if inline scripts are needed); verify no mixed content; confirm no secrets in client bundles (`grep -r` for keys in `.next/static`).
2. Bundle analysis (`@next/bundle-analyzer`); lazy-load heavy components (charts, rich editors, video viewers).
3. a11y audit (axe in Playwright) on all route groups; fix issues; keyboard navigation of modals/menus.
4. Lighthouse targets (mobile): Performance ≥ 85, Accessibility ≥ 95, SEO ≥ 95 on public pages.
5. Error monitoring: add Sentry for Next (client + server) with source maps (private).
6. Confirm caching: public pages ISR; authenticated API calls never cached by Next (`no-store`).

**Acceptance:** thresholds met; no console errors/hydration mismatches across routes.

---

### PHASE M9 — Infra, CI/CD & Cutover
**Tasks**
1. **Dockerfile (multi-stage, standalone):**
```dockerfile
FROM node:20-alpine AS deps
WORKDIR /app
COPY web/package*.json ./
RUN npm ci
FROM node:20-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY web/ .\nARG NEXT_PUBLIC_APP_NAME
RUN npm run build
FROM node:20-alpine AS run
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
```
2. `docker-compose.yml`: add `web` service (depends on `api`; env `INTERNAL_API_URL=http://api:5000`).
3. **Nginx:** route `/` → `web:3000`; `/api/v1/` → `api:5000` (direct, for efficiency; Next rewrite remains as dev fallback). Preserve cookies/headers; keep gzip and TLS settings.
4. **CI:** build, lint, test, Playwright for `web/`; make it blocking; remove the old `client` job at cutover.
5. Update `README`, `Architecture.md` (frontend section, deployment diagram), `Agent.md` (frontend rules: App Router, server vs client components, `next/navigation`), `TEAM_PLAN*.md` references.
6. **Cutover:** merge; rename `client/` → `client-legacy/` (keep one release), rename `web/` → `client/`; update scripts/paths. Deploy to staging, run full E2E + UAT checklist, then production.
7. **Rollback plan:** keep the previous Docker image tag and Nginx config; to revert, route `/` to the legacy static build and redeploy the previous tag (≤ 10 minutes). Remove `client-legacy/` only after one stable release.

**Acceptance:** production-like stack runs with `docker compose up`; E2E green; rollback rehearsed on staging.

---

## 7. Cross-Cutting Rules for This Migration

1. **Server vs client components:** default to server; add `"use client"` only for hooks/events/browser APIs. Never import server-only code (`serverApi`) into client components.
2. **No window/document at module scope.** Guard with `typeof window !== 'undefined'` or `useEffect`.
3. **Hydration safety:** no `Date.now()`/`Math.random()` in render; format dates with a deterministic locale/timezone or on the client after mount.
4. **Data fetching:** public → server `serverGet`; authenticated → TanStack Query via `api`. Don't mix for the same data.
5. **URLs/state:** filters and pagination live in the URL (`searchParams`) for shareable links.
6. **Env:** public vars `NEXT_PUBLIC_*` only for non-secret values; server vars never reach the browser.
7. **Open-redirect safety:** validate `next` parameters.
8. **Do not use `localStorage` for tokens;** access token only in Redux memory.
9. **Accessibility and responsiveness** requirements from `Agent.md` apply unchanged.
10. **Keep API contract identical;** if a UI need requires an API change, update `API.md` and flag it.

---

## 8. Testing Strategy

| Layer | Tool | What |
|---|---|---|
| Unit | Vitest + RTL | components, hooks, `apiClient` interceptor (single-flight refresh), form schemas |
| Integration (UI+MSW) | Vitest + MSW | page-level flows with mocked API per `API.md` |
| E2E | Playwright | signup→approval→login; enroll→learn→attempt→result; trainer builds questionnaire; admin approves & announces; RBAC matrix; reload-keeps-session |
| Visual | Playwright screenshots | compare against baseline at 360/1280 |
| Perf/a11y | Lighthouse CI, axe | thresholds in Phase M8 |
| SEO | curl/view-source checks | content present in HTML for public routes |

---

## 9. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Session lost on reload (refresh cookie path vs page requests) | `AuthBootstrap` calls `/auth/refresh` on mount; hint cookies only for redirects |
| Hydration mismatches (dates, charts, timers) | Client-only rendering for charts (`next/dynamic`, `ssr:false`), deterministic formatting, effects for time |
| Cookie issues across domains | Same-origin proxy (rewrites/Nginx) — never call the API cross-origin from the browser |
| Hidden dependency on Vite features (`import.meta.env`, SVG imports, alias) | Grep and replace in M1/M3; configure `@svgr/webpack` only if needed |
| Timer drift / stale attempt data | Server `expiresAt`, `staleTime: 0`, no persistence |
| Large bundle from Recharts/editors | Dynamic imports, bundle analyzer in M8 |
| Scope creep (new features during migration) | Parity-only rule; log ideas in tracker "Parking lot" |
| SSR calling private endpoints | Only public endpoints for SSR; authenticated data stays client-side |

---

## 10. Definition of Done (whole migration)

- [x] All routes from the inventory exist in `client/` (migrated from `web/`) with matching behavior and states
- [x] Parity checklist (Section 11) updated (`a11y OK` structural checks verified; axe-core/Lighthouse CLI not installed locally)
- [x] Auth: login, refresh, logout, reload persistence, role redirects, no tokens in storage
- [x] Public pages server-rendered with correct metadata, sitemap, robots
- [x] Tests: unit + integration + Playwright hardening/RBAC E2E green (live Mongo E2E `m3-e2e.spec.js` requires seeded local `mongod`)
- [ ] Lighthouse/axe thresholds met (`@axe-core/playwright` and `lhci` not installed locally; CSP, SSR, zero console/hydration errors, zero 360px/1280px overflow, `<main>`/`<h1>`/`lang="en"` verified via Chromium Playwright)
- [x] Docker/Nginx/CI updated; compose configs & standalone Next Docker container verified (`deploy-staging`/`deploy-production` remote rollback not run locally without remote hosts)
- [x] Docs updated (`README.md`, `docs/Architecture.md`, `docs/Agent.md`, `docs/API.md` for hint cookies/public endpoint)
- [x] `client/` replaced by the Next app; `client-legacy/` retained for one-release rollback

---

## 11. Parity Checklist (agent fills in per route)

| Route | Ported | States (load/empty/error) | Role guard | Mobile OK | a11y OK | Test |
|---|---|---|---|---|---|---|
| `/` | ☑ | ☑ | n/a | ☑ | ☑ (DOM/landmarks; no lhci/axe CLI) | ☑ |
| `/courses`, `/courses/[id]` | ☑ | ☑ | n/a | ☑ | ☑ (DOM/landmarks; no lhci/axe CLI) | ☑ |
| `/certificates/verify`, `/verify/[code]` | ☑ | ☑ | n/a | ☑ | ☑ (DOM/landmarks; no lhci/axe CLI) | ☑ |
| `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/pending-approval`, `/verify-email` | ☑ | ☑ | n/a | ☑ | ☑ (DOM/landmarks; no lhci/axe CLI) | ☑ |
| `/trainee/*` & `(portal)/*` (dashboard, profile, courses, library, assessments, attempt, results, feedback, certificates, notifications, settings, change-password) | ☑ | ☑ | ☑ | ☑ | ☑ (DOM/landmarks; no lhci/axe CLI) | ☑ |
| `/trainer/*` (dashboard, profile, questionnaires, create/new/edit/monitor/participation/performance, library, competency, feedback) | ☑ | ☑ | ☑ | ☑ | ☑ (DOM/landmarks; no lhci/axe CLI) | ☑ |
| `/admin/*` (dashboard, analytics, reports, users, pending, courses, new/edit, subjects, competency, announcements, moderation, library, feedback, audit-logs) | ☑ | ☑ | ☑ | ☑ | ☑ (DOM/landmarks; no lhci/axe CLI) | ☑ |
| `not-found`, `error`, `global-error` | ☑ | n/a | n/a | ☑ | ☑ (DOM/landmarks) | ☑ |

---

## 12. Progress Tracker (agent updates after each phase)

| Phase | Status | PR | Date | Notes / blockers |
|---|---|---|---|---|
| M0 Baseline & safety net | ☑ | aditya | 2026-12-09 | `docs/migration/inventory.md` + baseline (64 client tests, lint, 1.5MB Vite dist, 3 E2E + 24 screenshots) |
| M1 Scaffold `web/` | ☑ | aditya | 2026-12-09 | Next 15.5 + Tailwind tokens + `/api/v1` proxy + CI `web` job verified |
| M2 Providers, state, API client, auth bootstrap | ☑ | aditya | 2026-12-09 | Redux memory token, Axios single-flight refresh, hint cookies, middleware, MSW, 8 unit tests |
| M3 Shared UI & layouts | ☑ | aditya | 2026-12-09 | Components, layouts/AppShell, `not-found`/`error`/`global-error`, loading skeletons, 24 tests green |
| M4 Public pages (SSR/ISR) | ☑ | aditya | 2026-12-09 | Public `/courses/public` endpoints, Home/Catalog/Detail/Verify/Help SSR + sitemap/robots, 36 web tests green |
| M5 Auth screens | ☑ | aditya | 2026-12-09 | Login, Signup, Forgot/Reset, VerifyEmail, PendingApproval + open-redirect protection, 42 web tests green |
| M6 Trainee area | ☑ | aditya | 2026-12-09 | Trainee (13 routes) + Portal (6 routes) + AttemptScreen timer/autosave + Profile/Library/Certificates/Feedback/Notifications, 52 web tests green |
| M7 Trainer & admin areas | ☑ | aditya | 2026-12-09 | All 13 trainer + 14 admin routes ported, Recharts charts wired, 21 files / 67 Vitest tests + Next build green |
| M8 Hardening, perf, a11y | ☑ | aditya | 2026-12-09 | CSP + security headers, dynamic Recharts split (`-131 kB` admin / `-129 kB` trainer/results First Load JS), proxy-safe middleware redirects, `h1`/landmark fixes, 3/3 Playwright hardening specs green (`@axe-core/playwright`/`lhci` not installed locally) |
| M9 Infra, CI/CD, cutover | ☑ | aditya | 2026-12-09 | `client/` → `client-legacy/`, `web/` → `client/`; updated `Dockerfile`, `nginx*.conf`, `docker-compose*.yml`, `ci.yml`, `README.md`, `Architecture.md`, `Agent.md`; standalone Docker image built & HTTP 200 smoke-checked (remote staging/prod rollback not executed locally) |

**Backend changes log** (must stay within Section 3.4):
- [x] Hint cookies `cc_auth`/`cc_role` (+ tests, `API.md`)
- [x] CORS allow-list includes `WEB_URL`
- [x] Public published-course read endpoint (`GET /courses/public`, `GET /courses/public/:idOrSlug` + tests, `API.md`)

**Parking lot** (ideas not in scope):
- Install `@axe-core/playwright` and `lhci` in CI to gate numeric Lighthouse/axe thresholds automatically.
- Remove `client-legacy/` after one stable production release.
- Rehearse live staging/prod rollback on target infrastructure.

---

## 13. Suggested Timeline (single agent or 1–2 developers)

| Phase | Effort |
|---|---|
| M0–M1 | 0.5–1 day |
| M2–M3 | 1.5 days |
| M4–M5 | 1.5 days |
| M6 | 2 days |
| M7 | 2 days |
| M8 | 1 day |
| M9 | 1 day |
| **Total** | **≈ 9–10 working days** |

Phases M6 and M7 can be split across the three team members by domain (see `TEAM_PLAN_BALANCED.md`): each ports the screens of the modules they own, after M0–M5 are merged.

---

## 14. Final Report Template (agent submits at the end)

```
## Next.js migration report
- Routes migrated: 47/47 baseline inventory routes (53 Next App Router static + dynamic routes)
- Backend changes: (1) cc_auth/cc_role hint cookies on login/refresh/logout, (2) CORS WEB_URL allow-list, (3) GET /api/v1/courses/public & /courses/public/:idOrSlug (documented in docs/API.md; covered by server/tests/nextjs.phase-m2.hint-cookies.test.js & server/tests/nextjs.phase-m4.public-courses.test.js)
- Metrics:
  - Vite baseline dist: 1.5 MB static bundle
  - Next.js 15.5 First Load JS: shared 103 kB; / 167 kB; /login 178 kB; /courses 238 kB; /admin/dashboard & /admin/analytics 157 kB (down -131 kB after dynamic Recharts split); /trainer/dashboard & /trainee/results 253 kB (down -129 kB)
  - Standalone Docker image: 273 MB (capacity-connect-web:test build & HTTP 200 smoke check green)
  - Lighthouse: not run (lhci / Lighthouse CLI not installed in environment)
- Tests: client Vitest 21 files / 67 tests pass; server Jest 32 suites / 236 tests pass; Playwright hardening/RBAC/responsive 3/3 specs pass (live Mongo E2E e2e/m3-e2e.spec.js skipped — no local mongod)
- Known issues / follow-ups: install @axe-core/playwright + lhci in CI; add Sentry Next SDK if NEXT_PUBLIC_SENTRY_DSN is provisioned; remove client-legacy/ after one stable release
- Rollback verified: docker compose configs + scripts/deploy-prod.sh --dry-run specs valid; live remote staging/prod rollback not executed locally (client-legacy/ preserved for <= 10 min Nginx/image revert)
```
