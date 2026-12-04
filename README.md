# Capacity Connect

**Digital Capacity Building and Learning Management Portal** (MERN Stack)

## Documentation

- [PRD.md](docs/PRD.md) — Functional & non-functional requirements
- [Architecture.md](docs/Architecture.md) — System design, security, deployment
- [Model.md](docs/Model.md) — MongoDB collections, indexes, integrity rules
- [API.md](docs/API.md) — REST conventions, status codes, endpoint catalog
- [TEAM_PLAN_BALANCED.md](docs/TEAM_PLAN_BALANCED.md) — Team split & phase plan
- [Agent.md](docs/Agent.md) — Engineering conventions and checklists

## Quick Start (Phase 0 Foundations)

### 1. Environment

```bash
cp .env.example .env
```

### 2. Install dependencies

```bash
npm install
```

### 3. Start MongoDB (replica set `rs0`), Redis, and API via Docker Compose

```bash
docker compose up -d
```

### 4. Seed starter subjects

```bash
MONGO_URI="mongodb://localhost:27017/capacity_connect?replicaSet=rs0&directConnection=true" npm run seed --prefix server
```

### 5. Run Client & Server locally

```bash
npm run dev --prefix server   # http://localhost:5000 (/health, /ready)
npm run dev --prefix client   # http://localhost:5173 (Component Library Demo)
```

### 6. Lint, Format & Test

```bash
npm run lint
npm test --prefix server
npm test --prefix client
npm run build --prefix client
```

## Git Workflow & Branch Protection

- **Branches:** `main` (protected) ← `develop` ← `feature/<domain>-<desc>`
- **Commits:** Conventional Commits (`feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `ci`), enforced via Husky + commitlint.
- **GitHub Branch Protection (configure in Repository Settings → Branches):**
  - Protect `main` and `develop`:
    - Require a pull request before merging (at least 1 reviewer)
    - Require status checks to pass before merging:
      - `CI Gate` (from `.github/workflows/ci.yml`: lint, server tests, client test/build, Docker build)
      - `PR Checks` (from `.github/workflows/pr-validation.yml`: Conventional Commits on PR title/commits, non-empty description, forbidden files guard)
    - Do not allow bypassing the above settings
    - Restrict force pushes and deletions
