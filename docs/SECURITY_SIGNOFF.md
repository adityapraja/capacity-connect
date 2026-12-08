# Security Sign-Off Checklist (Phase 6 — OWASP-Aligned)

**Coordinator:** Member 3 (`om`)
**Repository Baseline:** `8aef249` (M1 Phases 0–6, M2 Phases 0–6, M3 Phases 0–6)

---

## 1. Control Verification Summary ([TEAM_PLAN_BALANCED.md §1.2](./TEAM_PLAN_BALANCED.md))

| Area | Owner | Verified Controls & Evidence | Status |
|---|---|---|---|
| **Broken access control (RBAC, ownership checks)** | M3 + all owners | `authenticate`, `authorize(...roles)`, `optionalAuthenticate` in [auth.middleware.js](../server/src/middlewares/auth.middleware.js); cross-module `401`/`403` sweep across **49 routes** in [m3.phase4.rbac-regression.test.js](../server/tests/m3.phase4.rbac-regression.test.js) | **Verified** |
| **Cryptographic failures (hashing, tokens, TLS)** | M3 / M1 | Node `crypto.scrypt` password hashing (with legacy bcrypt verification) in [auth.utils.js](../server/src/modules/auth/auth.utils.js); SHA-256 hashed refresh/reset/verification tokens; short-lived JWT access tokens (`900s`); HSTS (`maxAge: 31536000`, `includeSubDomains`) in [app.js](../server/src/app.js); Nginx/TLS production config in [nginx.prod.conf](../client/nginx.prod.conf) | **Verified** |
| **Auth failures (lockout, rotation, CSRF)** | M3 | 5-attempt lockout with expired-counter reset & `retryAfterSeconds` ([auth.service.js](../server/src/modules/auth/auth.service.js)); refresh token rotation + reuse family revocation; double-submit `cc_csrf` (`timingSafeEqual`) in [auth.controller.js](../server/src/modules/auth/auth.controller.js); Redis access-token `jti` + `revokedAfter` revocation | **Verified** |
| **Injection (NoSQL, XSS)** | M2 | `express-mongo-sanitize()` & `1mb` JSON limit in [app.js](../server/src/app.js); Zod validation middleware across routes; HTML sanitization & CSV formula-injection neutralization | **Verified** |
| **Insecure design (deadline/answer-key rules)** | M2 | `Question.correctOptionIds` / `explanation` `select:false`; `.select('+correctOptionIds')` and `passMarks` questionnaire fallback in [attempt.service.js](../server/src/modules/attempts/attempt.service.js); `passMarks` persisted on [attempt.model.js](../server/src/modules/attempts/attempt.model.js); server-clock `expiresAt` & auto-submit job; verified end-to-end in [m3.phase5.e2e-journey.test.js](../server/tests/m3.phase5.e2e-journey.test.js) | **Verified** |
| **Security misconfiguration (Helmet, CSP, CORS, Docker)** | M1 / M2 | Helmet CSP (`defaultSrc: 'self'`, `frameAncestors: 'none'`, `objectSrc: 'none'`), HSTS, referrer policy & `cors({ origin: env.CLIENT_URL, credentials: true })` in [app.js](../server/src/app.js); Docker Compose config validation in [ci.yml](../.github/workflows/ci.yml) | **Verified** |
| **Vulnerable components (`npm audit`, Trivy)** | M1 | GitHub Actions [ci.yml](../.github/workflows/ci.yml) runs `npm audit --omit=dev --audit-level=critical` and `aquasecurity/trivy-action@v0.36.0` | **Verified** |
| **Logging & monitoring failures (audit, Sentry)** | M1 / M2 | Immutable `AuditLog` covering `users`, `subjects`, `courses`, `competency`, `library`, `announcements`, `feedback` moderation, and `analytics` report exports; Winston/Morgan + request ID + `@sentry/node` in [app.js](../server/src/app.js) and [verify-observability.js](../server/src/scripts/verify-observability.js). *(Follow-up: `issueCertificate` / `revokeCertificate` in [certificate.service.js](../server/src/modules/certificates/certificate.service.js) do not yet emit `auditService.log` entries.)* | **Partial** |
| **SSRF / file upload abuse** | M3 / M1 | Magic-byte MIME verification (`PNG`/`JPEG`/`PDF`), user-key ownership checks, `http/https` URL allowlists, 5 MB file limit, and S3 presign MIME/extension/20-per-hr rate limit ([m3.phase2.profiles-security.test.js](../server/tests/m3.phase2.profiles-security.test.js), [m1.phase2.test.js](../server/tests/m1.phase2.test.js)) | **Verified** |

---

## 2. Phase 6 Verification & Follow-Up Notes

- Earlier cross-domain M2 integration blockers from Phase 4 (Node global `fetch` in `certificate.service.js`, `Attempt.passMarks`, `<Table>` props in `MyCertificatesPage.jsx`, and `/certificates/verify/:code` param/envelope handling) were resolved in M2 PRs `#22` and `#23`.
- **Non-blocking `v1.0` hardening follow-up:** Add `auditService.log` calls inside manual certificate issuance (`issueCertificate`) and revocation (`revokeCertificate`) in [certificate.service.js](../server/src/modules/certificates/certificate.service.js) so certificate admin actions appear in `/admin/audit-logs`.
- **Verification Coverage (`om` Phase 6):**
  - Cross-module RBAC sweep (`49` routes) in [m3.phase4.rbac-regression.test.js](../server/tests/m3.phase4.rbac-regression.test.js)
  - Full-stack HTTP lifecycle (`register -> approve -> login -> enroll -> library -> attempt autosave/submit -> feedback -> analytics -> CSV export -> certificate issue/verify/me/revoke -> logout`) in [m3.phase5.e2e-journey.test.js](../server/tests/m3.phase5.e2e-journey.test.js)
  - Real-browser Playwright E2E across public, admin, and trainee certificate/profile/notification flows in [e2e/m3-e2e.spec.js](../e2e/m3-e2e.spec.js)
