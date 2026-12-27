# Softhour Planner — Phased Development Roadmap

---

## Phase 1: Foundation & Core MVP (Initial Release)
**Goal:** Deliver a polished, production-ready core life planner with Cozy Nature Light & Dark themes, strict user isolation, and the signature interactive Growth Garden.

### Milestone 1.1: Project Scaffolding & Database Foundation
- Initialize `frontend/` (React + Vite + Tailwind + JavaScript) and `backend/` (FastAPI + SQLAlchemy + Alembic).
- Configure environment variables (`.env.example`), MySQL connection, and initial Alembic migration for Phase 1 tables.
- Seed `garden_items_catalog` and `achievements_catalog`.

### Milestone 1.2: Auth, User Preferences & Design System
- Implement JWT authentication (`/auth/register`, `/login`, `/refresh`, `/logout`).
- Build Cozy Nature Design System (`tokens.css` for *Cozy Meadow* Light and *Twilight Plum* Dark, typography, `<Card>`, `<Button>`, `<Input>`, `<Modal>`, `<AppShell>`).
- Implement `/settings` page with live theme switching and DB persistence.

### Milestone 1.3A (Catch-up): Core Productivity Foundation *(Completed)*
- **Catalog Seeding:** Idempotent seeding for `garden_items_catalog` and `achievements_catalog`.
- **User Profile & Preferences:** `GET/PATCH /users/me` and `PATCH /users/me/preferences` + Settings persistence.
- **Core Productivity Modules (Habits, Tasks, Calendar):**
  - **Tasks:** Full CRUD, filters (*Today, Upcoming, All, Completed*), detail drawer, and completion idempotency.
  - **Habit Garden:** Full CRUD, idempotent daily completion log (`PUT /habits/{id}/log`), 7-day non-punitive rhythm view.
  - **Calendar:** Month view, selected-day agenda, Event CRUD, timezone-safe UTC conversion, and due-task overlay.

### Milestone 1.4: Home Dashboard & Interactive Growth Garden *(Stage 1, Stage 2 & Stage 3 QA Complete)*
- **Home Dashboard:** Unified `/dashboard/summary` endpoint, greeting banner, Today's Tasks, Habit Snapshot, Today's Schedule, and Garden Mini-Card.
- **Growth Garden:** 5-stage animated SVG tree, interactive Shake Tree effect (leaves/petals + nature affirmations), item placement, achievements, and GP ledger.
- **QA & Verification:** Pytest API integration tests (auth, user isolation, idempotent GP awards) + responsive/accessibility audit (keyboard nav, contrast, mobile layout).

---

## Phase 2: Mindful Finance & Wellness Expansion
**Goal:** Introduce daily self-care and personal finance modules with calm Recharts data visualizations.
- **Wellness Corner *(Milestone 2.1 — Stage 1, 2 & 3 Complete)*:** Persistent daily water intake tracker (with idempotent `localStorage` migration), private daily mood journal & calendar, guided breathing player, 7/30-day Recharts trend charts, and dashboard water sync.
- **Budget Planner *(Milestone 2.2 — Stage 1, 2 & 3 Complete)*:** Income/expense/refund logging (`DECIMAL(19,4)`), currency integrity (`INR`/`USD`/`EUR`/`GBP`), category management, monthly & category budgets, savings goals & contributions, and Recharts spending breakdown & trend analytics.
- **Dashboard Integration *(Milestone 2.3 — Stage 1, 2 & 3 Complete)*:** Non-sensitive `wellness_today` projection (`WellnessSummaryCard`) + opt-in `show_budget_on_dashboard` (`BudgetOverviewWidget`, `false` default) + Settings toggle.
- **Calendar Enhancements:** Recurring events and drag-and-drop rescheduling. *(Milestone 2.4 — Stage 1 & Stage 2 Complete)*

---

## Phase 3: Reading, Goals & Deeper Garden Customization
**Goal:** Support long-term personal growth, reading habits, and richer garden personalization.
- **Reading Library *(Milestone 3.1 — Stages 1, 2, 3 & 4 Complete)*:** Bookshelf management (`want_to_read`, `currently_reading`, `paused`, `completed`), signed progress history (`reading_progress_logs`), private quotes & notes, `+25 GP` completion reward + reading achievements, and Home Dashboard `ReadingPreviewCard`.
- **Goals & Vision Board *(Milestone 3.2 — Stages 1, 2, 3 & 4 Complete)*:** Long-term goals with milestone tracking, Vision Board cards, `+30 GP` completion reward + `dream-builder` (`+20 GP`), linking Tasks/Habits to parent Goals, and Dashboard `GoalsPreviewCard`.
- **Growth Garden Expansion *(Milestone 3.3 — Stages 1, 2, 3 & 4 Complete)*:** Additional seasonal decorations (`season` metadata), `garden_profiles.season_theme` (`PATCH /garden/preferences`), 11 custom garden layout slots with atomic swap/replace, distinct SVG artwork for all 13 items, seasonal scene themes, and expanded achievement catalog (`14` total).
- **Platform Polish & Core Completion *(Milestone 3.4 — Stage 1 & Stage 2 Complete)*:** Settings Account Security (password change + active sessions list/revocation), Dashboard inline quick-add task, Task `estimated_minutes` input & formatting, Calendar dedicated 7-day Week View with optional Habit/Wellness suggestions, and private Wellness Sleep Tracking (`sleep_logs` + weekly chart, separate from Breathing Sessions).

---

## Phase 4: Polish, Performance & Export
- Data export *(Milestone 4.1 — Stages 1, 2 & 3 Complete)*: Versioned JSON, sanitized module CSV (24 collections), and ZIP bundle (`manifest.json`) backend endpoints + Settings **Export My Data** UI.
- Global Command Palette *(Milestone 4.2 — Stages 1, 2 & 3 Complete)*: Unified `GET /api/v1/search` backend + `Ctrl/Cmd + K` accessible Command Palette with navigation, quick actions, theme/motion toggles, and debounced live record search.
- PWA / offline-friendly read caching *(Milestone 4.3 — Stages 1, 2 & 3 Complete)*: `vite-plugin-pwa` (`generateSW`, `registerType: "prompt"`), web manifest, sage-leaf icons, static shell precaching, strict `NetworkOnly` `/api/` exclusion, `ConnectivityBanner`, offline `ApiError` normalization, `PwaUpdateBanner`, and Settings `InstallAppSection`.
- Production deployment hardening *(Milestone 4.4 — Stages 1–4 Complete; External Infra Pending)*:
  - **Implemented & Verified:** Repository `.gitignore`/Git prep (`main`), production `config.py` fail-fast validation, trusted-proxy auth rate limiting (`111` backend tests passing), privacy-safe structured JSON logging, live MySQL 8.0 backup & restore DR (`scripts/backup_mysql.sh`, `scripts/restore_mysql.sh`), `78` frontend tests, Vite PWA build, and `alembic check` (`696a1e9a23b6`).
  - **Implemented, Runtime Verification Pending:** `Dockerfile`s, `nginx.conf`, `Caddyfile`, `docker-compose.yml`, `age`/`gpg` encryption round-trip, and `.github/workflows/ci.yml` / `deploy.yml` (Docker, `age`/`gpg`, and `actionlint` unavailable on Windows host).
  - **Not Configured (External Infrastructure):** Linux VPS, domain/DNS, `production` environment secrets, and off-host backup bucket. *Production deployment has not occurred.*

### Milestone 5: Repository, CI Verification & Zero-Cost Deployment Readiness *(Stages 1–3 Complete; VPS/Domain Deferred)*
- **Stage 1:** Initialized GitHub remote (`aadi-dev246/softhour-planner`) and pushed clean `main` baseline.
- **Stage 2:** Verified `.github/workflows/ci.yml` end-to-end on GitHub Actions (backend + MySQL 8.0, frontend + PWA build, Docker Buildx + Compose syntax).
- **Stage 3:** Tightened `TRUSTED_PROXY_IPS` safe defaults (`127.0.0.1`), documented zero-cost hosting tradeoffs and future VPS/DNS/HTTPS/monitoring requirements, and verified full test/build/migration/hygiene suite.
