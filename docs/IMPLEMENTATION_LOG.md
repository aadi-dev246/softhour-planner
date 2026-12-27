# Softhour Planner — Implementation Log

---

## Milestone 1.1: Project Scaffolding and Environment Setup

**Date:** 2026-12-24  
**Status:** Completed

### 1. Summary of Implemented Structure
- **Backend (`backend/`):**
  - FastAPI application factory (`app/main.py`) with CORS middleware, lifespan pool cleanup, and `/api/v1` API versioning (`app/api/v1/router.py`).
  - Settings management via `pydantic-settings` (`app/core/config.py`) reading from `backend/.env`.
  - Unified JSON error handling (`app/core/exceptions.py`) matching the API specification error envelope.
  - SQLAlchemy 2.0 engine & session management (`app/db/session.py`, `app/db/base_class.py`, `app/db/base.py`).
  - All 12 Phase 1 ORM models (`users`, `user_preferences`, `habits`, `habit_logs`, `tasks`, `calendar_events`, `garden_profiles`, `garden_point_events`, `garden_items_catalog`, `user_garden_items`, `achievements_catalog`, `user_achievements`) configured with InnoDB and `utf8mb4_unicode_ci`.
  - Alembic initialized (`alembic.ini`, `alembic/env.py`, `alembic/script.py.mako`) with initial migration `9e36a638407c_initial_phase_1_schema.py`.
  - Health endpoint (`GET /api/v1/health`) verifying API and MySQL connectivity (`SELECT 1`).
- **Frontend (`frontend/`):**
  - React 18 + Vite + JavaScript + Tailwind CSS + React Router + Framer Motion + Recharts + Lucide React.
  - Feature-based directory structure (`src/app/`, `src/components/layout/`, `src/components/ui/`, `src/context/`, `src/features/`, `src/lib/`, `src/styles/`).
  - Cozy Meadow (Light) and Twilight Plum (Dark) CSS custom properties (`src/styles/tokens.css`) mapped to Tailwind (`tailwind.config.js`).
  - Zero-flash theme hydration script in `index.html` + `ThemeContext.jsx` with `localStorage` persistence and `reducedMotion` support.
  - Responsive `AppShell` (`Sidebar` on desktop, `MobileNav` on mobile) and React Router routes with lazy-loaded Phase 2 placeholders.
- **Environment & Git Hygiene:**
  - Created `.gitignore`, `backend/.gitignore`, `frontend/.gitignore`, `backend/.env.example`, and `frontend/.env.example`.

### 2. Verification Results
- **MySQL Connectivity:** Connected to local MySQL `8.0.46` on `127.0.0.1:3306`; `softhour_planner` database created/verified (`utf8mb4_unicode_ci`); SQLAlchemy `SELECT 1` returned `True`.
- **Alembic Migration:** Generated `9e36a638407c_initial_phase_1_schema.py` and applied `alembic upgrade head`; `alembic current` confirmed `9e36a638407c (head)`.
- **Schema Inspection:** Verified all 12 Phase 1 tables + `alembic_version`, foreign keys (`ON DELETE CASCADE`), indexes (`idx_tasks_user_status_due`, `idx_events_user_range`, `ix_users_email`, `ix_habits_user_id`, `ix_habit_logs_user_id`), and unique constraints (`uq_habit_log_date`, `uq_garden_event_key`, `uq_user_garden_item`, `uq_user_achievement`, `slug`, `ix_users_email`).
- **Backend Pytest:** `tests/test_health.py::test_health_endpoint_structure` — `1 passed`.
- **Frontend Production Build:** `npm run build` succeeded (`dist/` built in 17.22s).
- **Live Servers:**
  - FastAPI (`http://127.0.0.1:8000/api/v1/health`) returned `200 OK` `{"status":"ok","database":"connected","environment":"development"}`.
  - Vite (`http://localhost:5173/`) returned `200 OK` and proxied `/api/v1/health` to FastAPI with `200 OK`.

### 3. Notes / Remaining Items for Subsequent Milestones
- Catalog seeding (`garden_items_catalog`, `achievements_catalog`) and authentication/business modules are intentionally deferred to Milestones 1.2–1.4 per scope.

---

## Milestone 1.2: Design System & Dashboard Foundation

**Date:** 2026-12-24  
**Status:** Implemented (Production build verified; automated browser QA blocked by missing Chrome DevTools remote debugging)

### 1. Summary of Implemented Work
- **Design System & Tokens (`frontend/src/styles/tokens.css`, `frontend/tailwind.config.js`):**
  - Refined Cozy Meadow (Light) and Twilight Plum (Dark) CSS custom properties, typography scale (`Fraunces` + `Plus Jakarta Sans`), shape radii, shadows, and `--status-water` semantic token mapped into Tailwind CSS.
- **Reusable UI Primitives (`frontend/src/components/ui/`):**
  - `Card.jsx` (supports `interactive` lift and `padding` variants), `Button.jsx` (`primary`, `secondary`, `ghost`, `danger`, `sm/md/lg`), `Badge.jsx`, `ProgressBar.jsx`, `Checkbox.jsx` (botanical spring micro-interaction), and `Input.jsx`.
- **Responsive Application Shell (`frontend/src/components/layout/`):**
  - `Sidebar.jsx`: Persistent desktop sidebar with Softhour branding, all 10 module links (Home, Habits, Tasks, Calendar, Budget, Reading, Goals, Wellness, Garden, Settings) with `"Soon"` badges on unimplemented placeholders, active route highlighting, theme toggle, and static demo user profile.
  - `MobileNav.jsx`: Mobile bottom navigation bar (`Home`, `Habits`, `Tasks`, `Calendar`, `More` drawer for `Budget`, `Reading`, `Goals`, `Wellness`, `Garden`, `Settings`) preventing horizontal overflow.
  - `AppShell.jsx`: Responsive shell with mobile top bar, theme toggle, and demo avatar.
- **Home Dashboard (`frontend/src/features/dashboard/` & `frontend/src/assets/illustrations/`):**
  - Separated static demo data into `dashboardData.js` and created theme-adaptive SVG illustrations (`MeadowBannerSvg.jsx`, `GardenTreeSvg.jsx`).
  - Implemented `HomeDashboardPage.jsx` and `WeeklyConsistencyChart.jsx` (Recharts `AreaChart`) covering: Welcome Banner, Daily Overview (4 stat cards), Top Three Priorities (interactive checkboxes updating progress & demo GP), Today's Habits (interactive toggle + `"Remaining Only"` filter + friendly empty state), Water Tracker (`+250 ml` & reset controls), Today's Schedule, Reading Progress, Growth Garden Preview (tap-to-sway + affirmations), and Weekly Consistency chart.

### 2. Verification Results
- **Frontend Production Build (`npm run build`):** Passed (`✓ 2380 modules transformed`, `✓ built in 21.49s`).
- **Vite Dev Server (`npm run dev`):** Started and served `http://localhost:5173/` with `HTTP 200`.
- **Automated Browser QA (Chrome DevTools):** **Blocked** — `Could not find DevToolsActivePort` at `C:\Users\Aadi\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`. Live browser layout, theme toggle, click interactions, and browser console checks were not executed in Chrome.

---

## Milestone 1.3: Authentication & User Account Foundation

**Date:** 2026-12-24  
**Status:** Completed (Backend pytest suite, live end-to-end API/proxy verification, and frontend production build verified; interactive browser UI checks remain unverified without Chrome remote debugging)

### 1. Summary of Implemented Work
- **Database & Migrations (`backend/app/models/refresh_session.py`, `backend/alembic/versions/0bf24d423bb7_add_refresh_sessions.py`):**
  - Added `refresh_sessions` table (`id`, `user_id` FK `ON DELETE CASCADE`, `token_id` unique, `token_hash` unique SHA-256, `expires_at`, `revoked_at`, `last_used_at`, `created_at`).
  - Verified Alembic `upgrade head`, `downgrade -1`, and re-`upgrade head` to `0bf24d423bb7 (head)`.
- **Backend Auth & Security (`backend/app/core/security.py`, `backend/app/services/auth_service.py`, `backend/app/api/v1/auth.py`, `backend/app/api/deps.py`):**
  - Argon2id password hashing (`argon2-cffi`).
  - Short-lived JWT access tokens (`15` min default) and rotating JWT refresh tokens (`7` days default) stored hashed in `refresh_sessions`.
  - `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth` refresh cookie (`softhour_refresh_token`) with configurable `COOKIE_SECURE` and `COOKIE_DOMAIN`.
  - Double-submit CSRF protection (`softhour_csrf_token` cookie + `X-CSRF-Token` header) + `Origin` validation on `/auth/refresh` and `/auth/logout`.
  - Reuse detection: replaying a revoked refresh token revokes all active sessions for that user.
  - Endpoints: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`.
- **Frontend Auth & Routing (`frontend/src/lib/apiClient.js`, `frontend/src/context/AuthContext.jsx`, `frontend/src/app/ProtectedRoute.jsx`, `frontend/src/features/auth/`):**
  - In-memory-only access token storage (never `localStorage` or `sessionStorage`), deduplicated `refreshSession()` on `401` and initial app boot, CSRF header attachment, and `credentials: "include"`.
  - Cozy Nature `LoginPage.jsx`, `RegisterPage.jsx`, `AuthLayout.jsx`, `ProtectedRoute`, `PublicOnlyRoute`, and Sign Out controls in `Sidebar` and `AppShell`.

### 2. Verification Results
- **Backend Automated Tests (`pytest` on isolated `softhour_planner_test` DB):** `9 passed` (`test_auth.py` + `test_health.py`).
- **Frontend Production Build (`npm run build`):** Passed (`✓ 2387 modules transformed`, `✓ built in 19.09s`).
- **Live End-to-End Verification (Vite proxy `http://localhost:5173` → FastAPI `127.0.0.1:8000` → MySQL 8):**
  - `GET /` (`200`), `POST /api/v1/auth/register` (`201`), `GET /api/v1/auth/me` (`200`), `POST /api/v1/auth/refresh` without CSRF (`403`), `POST /api/v1/auth/refresh` with CSRF (`200`), `POST /api/v1/auth/logout` (`204`), `POST /api/v1/auth/login` (`200`), followed by cleanup of the temporary test user.
- **Interactive Browser QA:** Not executed via Chrome DevTools (remote debugging not enabled on host).

---

## Milestone 1.3A (Catch-up) — Stage 1: Catalog Seeding & User Profile/Preferences API

**Date:** 2026-12-24  
**Status:** Completed

### 1. Summary of Implemented Work
- **Idempotent Catalog Seeding (`backend/app/db/seed.py`):**
  - Seeded `8` items into `garden_items_catalog` and `5` achievements into `achievements_catalog` using stable slugs, updating catalog metadata without overwriting `user_garden_items` or `user_achievements`.
- **Users Profile & Preferences API (`backend/app/schemas/user.py`, `backend/app/services/user_service.py`, `backend/app/api/v1/users.py`):**
  - `GET /api/v1/users/me`: Returns authenticated `UserOut` (with `preferences`).
  - `PATCH /api/v1/users/me`: Updates `display_name` and `avatar_key` with `extra="forbid"` to reject protected account fields.
  - `PATCH /api/v1/users/me/preferences`: Validates `theme`, `week_start_day`, `time_format`, IANA `timezone` (`zoneinfo` + `tzdata`), `reduced_motion`, and `daily_water_goal_ml`.

### 2. Verification Results
- **Catalog Seed (`python -m app.db.seed` executed twice):** Second run created `0` duplicates; verified `8` `garden_items_catalog` rows and `5` `achievements_catalog` rows in MySQL.
- **Alembic Head:** `0bf24d423bb7 (head)` (no new migrations required).
- **Backend Pytest (`pytest -v` on isolated `softhour_planner_test` DB):** `14 passed` (`test_auth.py`, `test_health.py`, `test_seed.py`, `test_users.py`).

---

## Milestone 1.3A (Catch-up) — Stage 2: Habits, Tasks, and Calendar Backend

**Date:** 2026-12-24  
**Status:** Completed (Backend)

### 1. Summary of Implemented Work
- **Timezone & Date Utilities (`backend/app/core/datetime_utils.py`):**
  - User IANA timezone resolution (`zoneinfo`), local today calculation, UTC naive conversion with DST nonexistent (`INVALID_LOCAL_TIME`) and ambiguous (`AMBIGUOUS_LOCAL_TIME`) detection, and UTC ISO-8601 serialization.
- **Habits Backend (`app/schemas/habit.py`, `app/services/habit_service.py`, `app/api/v1/habits.py`):**
  - `GET/POST/PATCH/DELETE /api/v1/habits` + idempotent `PUT /api/v1/habits/{habit_id}/log` (explicit `completed_count` or `is_completed` upsert, 7-day history, total completions, custom `1..7` schedule validation, and `habit_log:{id}:{YYYY-MM-DD}` reward key readiness).
- **Tasks Backend (`app/schemas/task.py`, `app/services/task_service.py`, `app/api/v1/tasks.py`):**
  - `GET/POST/PATCH/DELETE /api/v1/tasks` with `today`/`upcoming`/`all`/`completed` filters, priority/category/search filters, idempotent `completed_at` management, `goal_id` association guard (`422`), and `task_complete:{id}` reward key readiness.
- **Calendar Backend (`app/schemas/calendar.py`, `app/services/calendar_service.py`, `app/api/v1/calendar.py`):**
  - `GET/POST/PATCH/DELETE /api/v1/calendar/events` with overlap range querying (`start_at <= end_utc AND end_at >= start_utc`), `due_tasks` summary, all-day support, and UTC storage/IANA conversion.

### 2. Verification Results
- **Alembic Check:** `0bf24d423bb7 (head)`, `alembic check` reported `No new upgrade operations detected.`
- **Backend Pytest (`pytest -v` on isolated `softhour_planner_test` DB):** `23 passed` (`test_auth.py`, `test_health.py`, `test_seed.py`, `test_users.py`, `test_habits.py`, `test_tasks.py`, `test_calendar.py`).

---

## Milestone 1.3A (Catch-up) — Stage 3: Frontend Integration (Settings, Habits, Tasks, Calendar)

**Date:** 2026-12-24  
**Status:** Completed (Frontend unit tests, production build, and backend regression suite verified; interactive Chrome DevTools browser QA not executed because remote debugging is not enabled on host)

### 1. Summary of Implemented Work
- **Shared UI Primitives (`frontend/src/components/ui/`):**
  - Added accessible `Modal.jsx`, `Drawer.jsx`, `ConfirmDialog.jsx`, `EmptyState.jsx`, `Skeleton.jsx`, `Select.jsx`, and `Textarea.jsx` with Escape-key handling, focus restoration, and `reducedMotion` support.
- **API Integration & Context Sync:**
  - Added `usersApi.js`, `habitsApi.js`, `tasksApi.js`, and `calendarApi.js` using `apiClient.js`.
  - Updated `AuthContext.jsx` to sync persisted user preferences (`theme`, `reduced_motion`) into `ThemeContext` and `localStorage` on login/register/refresh and profile saves.
  - Extended `dateUtils.js` with IANA timezone helpers (`getTodayInTimeZone`, `getDateKeyInZone`, `formatTimeInZone`, `toLocalDateTimeInput`, `getMonthGridDays`, `getMonthQueryBounds`).
- **Functional Pages:**
  - `SettingsPage.jsx`: Connected to `GET/PATCH /users/me` and `PATCH /users/me/preferences` (display name, botanical avatar, read-only email, Cozy Meadow/Twilight Plum theme, week start day, 12h/24h format, IANA timezone, reduced motion, daily water goal).
  - `HabitsPage.jsx`, `HabitCard.jsx`, `HabitFormModal.jsx`: Full habit CRUD, archive/restore filter, 7-day history, target-per-day progress, and explicit idempotent `PUT /habits/{id}/log` completion controls.
  - `TasksPage.jsx`, `TaskRow.jsx`, `TaskFormModal.jsx`, `TaskDetailDrawer.jsx`: Full task CRUD, Today/Upcoming/All/Completed tabs, priority/category/search filters, explicit completion/reopen feedback, and detail drawer.
  - `CalendarPage.jsx`, `EventModal.jsx`: Month grid respecting `week_start_day`, previous/next/Today navigation, selected-day agenda, `due_tasks` indicators, all-day events, and timezone-safe event CRUD.

### 2. Verification Results
- **Frontend Unit Tests (`npm test` via `node --test src/lib/dateUtils.test.js`):** `4 passed`, `0 failed`.
- **Frontend Production Build (`npm run build`):** Passed (`✓ 2407 modules transformed`, `✓ built in 21.05s`).
- **Interactive Browser QA:** Not executed via Chrome DevTools (remote debugging not enabled on host).

---

## Milestone 1.4 — Stage 1: Backend Garden Engine & Dashboard API

**Date:** 2026-12-24  
**Status:** Completed (Backend)

### 1. Summary of Implemented Work
- **Garden Engine (`backend/app/services/garden_service.py`, `app/schemas/garden.py`, `app/api/v1/garden.py`):**
  - Implemented `GardenService.award_points()` with central reward amounts (`task_complete: 10`, `habit_log: 15`), `SELECT ... FOR UPDATE` row locking on `garden_profiles`, `begin_nested()` savepoints on `uq_garden_event_key (user_id, event_key)`, non-recursive achievement evaluation with deterministic `achievement:{slug}` bonus keys, and monotonic tree stage progression (`1..5`).
  - Implemented `GET /api/v1/garden`, `POST /api/v1/garden/shake` (5s rate limit, `0` GP), and `PATCH /api/v1/garden/items/{item_id}/placement` (unlocked-item & slot validation).
  - Integrated `award_points()` atomically into `task_service.py` and `habit_service.py` with explicit rollback guards on exception.
- **Dashboard API (`backend/app/services/dashboard_service.py`, `app/schemas/dashboard.py`, `app/api/v1/dashboard.py`):**
  - Implemented `GET /api/v1/dashboard/summary` aggregating real user-scoped tasks, habits, overlapping calendar events, garden state, 7-day consistency, and persisted `daily_water_goal_ml` in the user's IANA timezone.

### 2. Verification Results
- **Backend Pytest (`pytest -v` on isolated `softhour_planner_test` DB):** `29 passed` (`test_garden.py`, `test_dashboard.py`, `test_auth.py`, `test_users.py`, `test_habits.py`, `test_tasks.py`, `test_calendar.py`, `test_seed.py`, `test_health.py`).
- **Alembic Head:** `0bf24d423bb7 (head)`, `alembic check` confirmed no new upgrade operations.

---

## Milestone 1.4 — Stage 2: Frontend Dashboard & Interactive Growth Garden

**Date:** 2026-12-24  
**Status:** Completed (Frontend unit tests, code-split production build, and backend regression suite verified; interactive Chrome DevTools browser QA not executed because remote debugging is not enabled on host)

### 1. Summary of Implemented Work
- **Toast Notifications (`frontend/src/context/ToastContext.jsx`):**
  - Implemented `ToastProvider` and `notifyGardenAward()` displaying `+GP`, achievement unlocks, and decoration unlocks only when `points_awarded > 0`, respecting `reducedMotion`.
- **Live Home Dashboard (`frontend/src/features/dashboard/HomeDashboardPage.jsx`, `dashboardApi.js`, `waterStorage.js`):**
  - Replaced all static demo arrays with live `GET /api/v1/dashboard/summary` data, interactive task/habit completion with `+GP` toasts, localStorage timezone-scoped Water Tracker using persisted `daily_water_goal_ml`, compact `"Reading Library — Coming in Phase 3"` preview, and lazy-loaded `WeeklyConsistencyChart`.
- **Interactive Growth Garden (`frontend/src/features/garden/`, `frontend/src/assets/illustrations/GardenTreeSvg.jsx`):**
  - Implemented 5-stage SVG tree (`Seedling` → `Sprout` → `Young Sapling` → `Blooming Tree` → `Ancient Canopy`) with placed decoration slots.
  - Implemented `GrowthGardenPage.jsx`, `LeafParticles.jsx`, and `GardenShop.jsx` supporting `GET /garden`, `POST /garden/shake` (rate-limited, 0 GP), and `PATCH /garden/items/{id}/placement`.
- **Performance & Code Splitting (`frontend/vite.config.js`, `frontend/src/app/router.jsx`):**
  - Configured `React.lazy` + `Suspense` for all route pages and `WeeklyConsistencyChart`, plus Vite `manualChunks` (`vendor-react`, `vendor-motion`, `vendor-recharts`, `vendor-icons`), reducing the main entry chunk from `809.01 kB` to `58.90 kB` (`15.49 kB` gzip) and eliminating the >500 kB chunk warning.

### 2. Verification Results
- **Frontend Unit Tests (`npm test`):** `7 passed`, `0 failed` (`dateUtils.test.js`, `waterStorage.test.js`, `gardenHelpers.test.js`).
- **Frontend Production Build (`npm run build`):** Passed (`✓ 2415 modules transformed`, `✓ built in 36.97s`, zero chunk-size warnings).
- **Interactive Browser QA:** Not executed via Chrome DevTools (remote debugging not enabled on host).

---

## Milestone 1.4 — Stage 3: Final QA, Accessibility, Responsive Verification & Stabilization

**Date:** 2026-12-24  
**Status:** Completed (Live E2E Journeys A–E, security/bundle audit, frontend & backend test suites, production build, and Alembic check verified; interactive Chrome DevTools browser QA blocked by missing `DevToolsActivePort`)

### 1. Verification Summary
- **Live End-to-End Journeys A–E (Vite proxy `http://localhost:5173` → FastAPI `127.0.0.1:8000` → MySQL 8):**
  - **Journey A (New User):** Registered, verified `0 GP` / Stage 1, completed habit & task, verified GP award & refresh persistence.
  - **Journey B (Habit Rewards):** `target_per_day=2` awarded `0` GP at count `1`, `+25` GP (`+15` habit + `+10` achievement) at count `2`, and `0` GP on repeated request.
  - **Journey C (Task Rewards):** Task completion set `completed_at` and awarded `+10` GP; reopening cleared `completed_at` without deducting GP; recompleting awarded `0` GP.
  - **Journey D (Garden):** Placed `starter-acorn` at `center` (`200`), shook tree (`200`, `0` GP), and verified `429 RATE_LIMITED` cooldown on rapid repeat.
  - **Journey E (Preferences):** Updated `theme`, `timezone`, `week_start_day`, `time_format`, `reduced_motion`, and `daily_water_goal_ml`, then verified persistence across `/auth/refresh` and `/dashboard/summary`.
- **Security & Bundle Audit:**
  - Verified `localStorage` stores only `softhour_theme`, `softhour_reduced_motion`, and `softhour_water_<userId>_<date>` (zero access tokens or secrets).
  - Verified `frontend/dist/` contains zero environment secrets (`JWT_SECRET`, `DATABASE_URL`, `mysql+pymysql`).
- **Automated Tests & Build:**
  - Frontend `npm test`: `7 passed`, `0 failed`.
  - Frontend `npm run build`: `✓ built in 22.88s` (main entry `58.90 kB` / `15.49 kB` gzip; zero chunk warnings).
  - Backend `pytest -v`: `29 passed` on isolated `softhour_planner_test` DB.
  - Alembic: `0bf24d423bb7 (head)`, `alembic check` reported `No new upgrade operations detected.`
- **Browser QA:** Automated Chrome DevTools check could not connect (`Could not find DevToolsActivePort`); manual visual checklist provided in the Stage 3 Release-Readiness Report.

---

## Milestone 2.1 — Stage 1: Backend Wellness Foundation

**Date:** 2026-12-24  
**Status:** Completed (Backend)

### 1. Summary of Implemented Work
- **Database & Migrations (`backend/app/models/wellness.py`, `backend/alembic/versions/d819b1a5ad82_add_wellness_tables.py`):**
  - Added `water_logs` (`idx_water_logs_user_date`, `uq_water_migration_key (user_id, migration_key)`), `mood_entries` (`uq_mood_entry_user_date (user_id, log_date)`), and `breathing_sessions` (`idx_breathing_user_date`).
  - Verified Alembic `upgrade head`, `downgrade -1`, and re-`upgrade head` to `d819b1a5ad82 (head)`.
- **Wellness API & Service (`app/schemas/wellness.py`, `app/services/wellness_service.py`, `app/api/v1/wellness.py`):**
  - Water CRUD (`GET/POST/PATCH/DELETE /api/v1/wellness/water`) + idempotent `POST /api/v1/wellness/water/migrate` using `(user_id, migration_key)` and `begin_nested()` savepoints (`0` GP).
  - Private Daily Mood Journal (`GET /wellness/moods`, `PUT /wellness/moods/{log_date}`, `DELETE /wellness/moods/{log_date}`) with `mood_level`, validated `emotion_tags`, and `journal_note` (`<= 2000` chars).
  - Guided Breathing (`GET/POST/DELETE /wellness/breathing`) with pattern allowlist, `30..3600`s duration bounds, and `0` GP.
  - Unified `GET /wellness/summary` + `water_today_ml` added to `GET /dashboard/summary`.

### 2. Verification Results
- **Backend Pytest (`pytest -v` on isolated `softhour_planner_test` DB):** `33 passed` (`test_wellness.py` + full Milestone 1.x regression suite).
- **Alembic Head:** `d819b1a5ad82 (head)`, `alembic check` confirmed no new upgrade operations.

---

## Milestone 2.1 — Stage 2: Frontend Wellness Implementation

**Date:** 2026-12-24  
**Status:** Completed (Frontend unit tests, code-split production build, backend regression suite, and live proxy integration verified; interactive Chrome DevTools browser QA remains unverified on this host)

### 1. Summary of Implemented Work
- **Wellness Feature (`frontend/src/features/wellness/`):**
  - `api/wellnessApi.js`, `utils/waterMigration.js`, `utils/breathingHelpers.js`, `utils/wellnessHelpers.js`.
  - `components/WaterTrackerPanel.jsx`: `+250 ml`/`+500 ml` quick-add, custom entry (`50..5000 ml`), edit modal, delete confirmation, historical date picker, and progress bar vs `daily_water_goal_ml`.
  - `components/MoodJournalPanel.jsx` & `components/WellnessHistoryCalendar.jsx`: 5-level visual mood selector, emotion tags, private reflection textarea (`<= 2000` chars), monthly mood calendar, and delete confirmation.
  - `components/BreathingPlayer.jsx`: 4 guided patterns (`box_breathing`, `4_7_8`, `calm_breath`, `energizing_breath`), `1–10` min duration, Framer Motion orb with static reduced-motion fallback, pause/resume/stop (abandoned sessions not saved), and 7-day mindfulness history.
  - `components/WellnessInsightsCharts.jsx` (lazy-loaded Recharts): 7/30-day water, mood (`connectNulls={false}`), and mindfulness charts with honest empty states.
  - `pages/WellnessPage.jsx`: Lazy-loaded `/wellness` route with `implemented: true` in `moduleRegistry.js`.
- **Dashboard & Migration (`HomeDashboardPage.jsx`):**
  - Replaced local-only `waterStorage.js` with persistent backend water (`summary.water_today_ml` + `wellnessApi.addWater`) and automatic idempotent `migrateLegacyWaterForUser` on mount.

### 2. Verification Results
- **Frontend Unit Tests (`npm test`):** `12 passed`, `0 failed`.
- **Frontend Production Build (`npm run build`):** Passed (`✓ 2424 modules transformed`, `✓ built in 45.46s`, zero chunk-size warnings).
- **Backend Regression Suite (`pytest -v`):** `33 passed`.
- **Live Vite Proxy Integration:** Verified `POST /wellness/water`, `POST /wellness/water/migrate`, `GET /dashboard/summary`, `PUT /wellness/moods/{date}`, `POST /wellness/breathing`, and `GET /wellness/summary` through `http://localhost:5173`.


---

## Milestone 2.1 — Stage 3: Final QA, Accessibility & Stabilization

**Date:** 2026-12-24  
**Status:** Completed (Live E2E API & regression checks, frontend unit tests, production build, code/accessibility/bundle-leak audits, backend pytest, and Alembic schema checks passed; interactive Chrome DevTools visual QA blocked by host missing `DevToolsActivePort`)

### 1. Verification Summary
- **Live Vite Proxy E2E & Regression (`http://localhost:5173/api/v1/...` -> FastAPI -> MySQL 8):**
  - Water E2E: `+250`, `+500`, custom `350`, `PATCH` to `400`, `DELETE` `500`, historical `2026-12-20`, `POST /wellness/water/migrate` (`entries_created == 1` then duplicate `entries_created == 0`), `/dashboard/summary` `water_today_ml == 950`.
  - Mood E2E & Privacy: All 5 mood levels (`very_low`, `low`, `neutral`, `good`, `excellent`), `emotion_tags`, `2000`-char `journal_note`, verified `"journal_note"` absent from `/dashboard/summary`, cross-user `GET` returned `[]`, `DELETE` returned `204`.
  - Breathing E2E: All 4 patterns (`box_breathing`, `4_7_8`, `calm_breath`, `energizing_breath`) persisted with `0` GP awarded.
  - Regression: Habit log (`+25` GP with `first-seed-planted`), Task completion (`+10` GP), Garden total `35` GP, `POST /garden/shake` `35` GP (`0` GP awarded). Temporary test users cleaned up.
- **Code & Bundle Audit:**
  - Verified `window.clearInterval` cleanup in `BreathingPlayer.jsx`, `aria-label` coverage across wellness icon/date controls, zero `console.log` statements in `frontend/src/features/wellness/`, and `0` occurrences of `DATABASE_URL|JWT_SECRET|mysql+pymysql` in `frontend/dist/assets/*.js`.
- **Frontend Tests (`npm test`):** `12 passed`, `0 failed`.
- **Frontend Production Build (`npm run build`):** `✓ 2424 modules transformed`, `✓ built in 18.86s`; `index` bundle `61.23 kB` (`16.16 kB` gzip), `WellnessPage` `27.35 kB`, `WellnessInsightsCharts` `4.65 kB`, `vendor-recharts` `417.80 kB` (code-split).
- **Backend Pytest (`pytest -v` on `softhour_planner_test`):** `33 passed` in `31.29s` (`1` Starlette `BlockingPortal` deprecation warning).
- **Alembic:** `alembic current` -> `d819b1a5ad82 (head)`; `alembic check` -> `No new upgrade operations detected.`
- **Browser Visual QA (`1440x900`, `768x1024`, `390x844`):** Blocked — Chrome remote debugging not active on host (`Could not find DevToolsActivePort for chrome at C:\Users\Aadi\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`).

---

## Milestone 2.2 — Stage 1: Backend Budget Foundation

**Date:** 2026-12-24  
**Status:** Completed (Backend)

### 1. Summary of Implemented Work
- **Database & Migrations (`backend/app/models/budget.py`, `backend/app/models/user.py`, `backend/alembic/versions/6d75fdbc0aba_add_budget_planner_tables.py`):**
  - Added `user_preferences.preferred_currency` (`VARCHAR(3)`, default `'INR'`) and six `DECIMAL(19,4)` budget tables: `budget_categories`, `budget_transactions`, `monthly_budgets`, `category_budgets`, `savings_goals`, and `savings_contributions`.
  - Enforced composite same-user foreign keys (`(user_id, category_id)`, `(user_id, related_transaction_id)`, `(user_id, monthly_budget_id)`, `(user_id, goal_id)`), `CHECK` constraints (month `1..12`, year `2000..2100`, positive amounts/targets, non-negative budget limits), and `uq_budget_tx_client_req (user_id, client_request_id)`.
  - Verified Alembic `upgrade head`, `downgrade -1`, re-`upgrade head` to `6d75fdbc0aba (head)`, and `alembic check`.
- **Currency & Category Integrity (`app/services/user_service.py`, `app/services/budget_service.py`, `app/services/auth_service.py`):**
  - Seeded 16 default income/expense categories on registration and lazily via `ensure_default_categories`.
  - Blocked `preferred_currency` changes (`409 Conflict`) once budget records exist; enforced single-currency records and currency-specific decimal scale validation.
  - Implemented atomic category deletion with `reassign_to_category_id` (merging `CategoryBudget` rows safely) and blocked type changes when referenced.
- **Transactions, Refunds, Budgets, Savings & Analytics (`app/schemas/budget.py`, `app/api/v1/budget.py`, `app/api/v1/router.py`):**
  - Implemented `POST /budget/transactions` idempotency (`client_request_id` + SHA-256 `request_payload_hash` returning original on exact match or `409` on mismatch).
  - Implemented `refund` transactions linked to `expense` via `related_transaction_id` (cumulative refunds `<= parent.amount`, reducing net expenses without inflating income).
  - Implemented monthly & category budgets, savings goals & contributions (with auto `completed`/`active` status transitions and zero expense double-counting), `GET /budget/summary`, and `GET /budget/analytics`.
  - Kept `GET /dashboard/summary` free of financial data.

### 2. Verification Results
- **Backend Pytest (`pytest -v` on isolated `softhour_planner_test` DB):** `37 passed` in `44.77s` (`test_budget.py` + full Milestone 1.x and 2.1 regression suite).
- **Alembic Head:** `6d75fdbc0aba (head)`, `alembic check` confirmed no new upgrade operations.

---

## Milestone 2.2 — Stage 2A: Frontend Budget Dashboard

**Date:** 2026-12-24  
**Status:** Completed (Frontend unit tests and code-split production build verified)

### 1. Summary of Implemented Work
- **Budget API & Precision Utilities (`frontend/src/features/budget/api/budgetApi.js`, `utils/currency.js`, `utils/budgetHelpers.js`):**
  - Added full `/api/v1/budget/*` API client wrapper and `BigInt` minor-unit / string-based decimal formatting (`Intl.NumberFormat` directly on decimal strings without JS float math).
- **Budget Dashboard (`pages/BudgetPage.jsx`, `components/*`):**
  - Implemented lazy-loaded `/budget` route (`moduleRegistry.js` `implemented: true`, `router.jsx`) with month/year navigation, `FinancialSummaryCards`, `BudgetHealthCard`, `CategorySpendingCard`, `RecentTransactionsCard`, and `FinancialInsightsCard`.
  - Handled zero-income (`null` rates), zero-budget (`EmptyState`), negative net expenses (refund credits), and loading/error states cleanly across Cozy Meadow and Twilight Plum tokens.

### 2. Verification Results
- **Frontend Unit Tests (`npm test`):** `18 passed`, `0 failed`.
- **Frontend Production Build (`npm run build`):** `✓ 2433 modules transformed`, `✓ built in 22.76s` (`BudgetPage` chunk `21.95 kB` / `6.15 kB` gzip).

---

## Milestone 2.2 — Stage 2B.1: Transaction CRUD

**Date:** 2026-12-24  
**Status:** Completed (Frontend unit tests and code-split production build verified)

### 1. Summary of Implemented Work
- **Transaction CRUD (`TransactionFormModal.jsx`, `TransactionListPanel.jsx`, `BudgetPage.jsx`):**
  - Implemented create, edit, and delete workflows for `income`, `expense`, and `refund` transactions within `/budget`, refreshing both the monthly transaction list and overview summary after every mutation.
  - Added refund-specific workflow: eligible original expense selector (including cross-month expenses), `BigInt` minor-unit calculation of original/refunded/remaining refundable amounts (`computeRefundAvailability`), locked category matching, cash-date explanation, and `client_request_id` idempotency (`generateClientRequestId`).
  - Added `validateDecimalInput`, `sumDecimalStrings`, `subtractDecimalStrings`, and `minorUnitsToDecimalString` in `currency.js`.

### 2. Verification Results
- **Frontend Unit Tests (`npm test`):** `20 passed`, `0 failed`.
- **Frontend Production Build (`npm run build`):** `✓ 2435 modules transformed`, `✓ built in 21.64s` (`BudgetPage` chunk `35.91 kB` / `9.94 kB` gzip).

---

## Milestone 2.2 — Stage 2B.2: Category Management & Transaction Discovery

**Date:** 2026-12-24  
**Status:** Completed (Frontend unit tests, production build, and backend pytest regression suite verified)

### 1. Summary of Implemented Work
- **Backend (`app/api/v1/budget.py`, `app/services/budget_service.py`):**
  - Added `sort` query parameter (`newest`, `oldest`, `highest_amount`, `lowest_amount`) to `GET /api/v1/budget/transactions` so paginated sorting operates across all matching records.
- **Category Manager (`CategoryManagerModal.jsx`):**
  - Separate `Expense Categories` and `Income Categories` tabs with `Default` / `Custom` / `Archived` badges, custom creation/editing (name & color), archive/restore, and deletion with atomic `reassign_to_category_id` selection (same-type, non-archived targets).
- **Transaction Discovery & Pagination (`TransactionListPanel.jsx`, `BudgetPage.jsx`, `budgetHelpers.js`):**
  - Added search (`search`), type filter (`All`, `Income`, `Expense`, `Refund`), category filter (including archived for history), payment method filter, date-range filter (`start_date`, `end_date`), sort selector, "Clear all filters", result count, and backend pagination (`limit=20`, `offset`, `total_count`) with automatic page-1 reset on filter/month changes.

### 2. Verification Results
- **Frontend Unit Tests (`npm test`):** `22 passed`, `0 failed`.
- **Frontend Production Build (`npm run build`):** `✓ 2436 modules transformed`, `✓ built in 52.48s` (`BudgetPage` chunk `47.60 kB` / `12.86 kB` gzip).
- **Backend Pytest (`pytest -v`):** `40 passed`, `0 failed` in `54.42s`.

---

## Milestone 2.2 — Stage 2C.1: Monthly Budget Management

**Date:** 2026-12-24  
**Status:** Completed (Frontend unit tests, production build, and backend pytest regression suite verified)

### 1. Summary of Implemented Work
- **Backend (`app/schemas/budget.py`, `app/services/budget_service.py`):**
  - Added `is_configured`, `created_at`, and `updated_at` to `MonthlyBudgetOut` so unset budgets are cleanly distinguished from explicitly saved `0.00` budgets.
  - Updated `upsert_monthly_budget` to preserve existing historical allocations on archived categories while still blocking new allocations to archived categories.
- **Frontend (`MonthlyBudgetPanel.jsx`, `MonthlyBudgetEditorModal.jsx`, `BudgetPage.jsx`, `currency.js`):**
  - Implemented `MonthlyBudgetPanel` with overall budget health, `Not configured` vs `Zero overall cap` vs `On track` / `Over budget` indicators, `Category Allocations` progress cards, `Unbudgeted Spending` list with quick `Set limit` action, and `ConfirmDialog` before removing allocations.
  - Implemented `MonthlyBudgetEditorModal` using `BigInt`-based `validateNonNegativeDecimalInput` and `sumDecimalStrings`, refreshing both `loadMonthlyBudget()` and `loadSummary()` after every save or removal.

### 2. Verification Results
- **Frontend Unit Tests (`npm test`):** `23 passed`, `0 failed`.
- **Frontend Production Build (`npm run build`):** `✓ 2438 modules transformed`, `✓ built in 32.90s` (`BudgetPage` chunk `63.61 kB` / `15.61 kB` gzip).
- **Backend Pytest (`pytest -v`):** `41 passed`, `0 failed` in `51.81s`.

---

## Milestone 2.2 — Stage 2C.2: Budget Tracking & Financial Insights

**Date:** 2026-12-24  
**Status:** Completed (Frontend unit tests and code-split production build verified)

### 1. Summary of Implemented Work
- **Lazy-Loaded Financial Analytics (`BudgetAnalyticsCharts.jsx`, `BudgetPage.jsx`):**
  - Added the `Analytics` tab on `/budget` with `3 Months`, `6 Months`, and `12 Months` range selector, lazy-loaded via `React.lazy` + `Suspense`.
  - Implemented 5 theme-aware Recharts visualizations: Income vs Net Expenses vs Savings Contributions (`BarChart`), Monthly Budget vs Actual Spending (`BarChart`), Net Cash Flow Trend (`LineChart` with zero reference line), Category Spending Share (`PieChart` donut), and Category Planned vs Actual (`BarChart`), all respecting `reducedMotion`.
- **Deterministic Insights (`budgetHelpers.js`, `FinancialInsightsCard.jsx`, `currency.js`):**
  - Added `buildAnalyticsInsights` using `BigInt` comparisons to surface month-over-month spending and savings changes only when the prior month has recorded activity.
  - Added `toChartPlotValue` strictly for SVG coordinates while tooltips format authoritative backend decimal strings via `formatMoneyDisplay`.

### 2. Verification Results
- **Frontend Unit Tests (`npm test`):** `25 passed`, `0 failed`.
- **Frontend Production Build (`npm run build`):** `✓ 2439 modules transformed`, `✓ built in 23.24s`; `BudgetAnalyticsCharts` split into `9.70 kB` (`2.58 kB` gzip) and `vendor-recharts` into `445.63 kB` (`118.10 kB` gzip).

---

## Milestone 2.2 — Stage 2D: Savings Goals & Contributions

**Date:** 2026-12-24  
**Status:** Completed (Frontend unit tests and code-split production build verified)

### 1. Summary of Implemented Work
- **Savings Goals & Contributions (`SavingsGoalsPanel.jsx`, `SavingsGoalFormModal.jsx`, `GoalContributionsModal.jsx`, `BudgetPage.jsx`):**
  - Added the `Savings Goals` tab on `/budget` with active-goal aggregate summary (`computeSavingsGoalsSummary`), individual goal cards, create/edit goal modal (preventing targets below existing `saved_amount`), archive/restore, delete confirmation, and contribution history modal with add/remove synchronization across goals, `loadSummary()`, and `loadAnalytics()`.
  - Displayed milestone celebration toast when a contribution brings a goal to `completed` status; kept Garden reward engine untouched (no GP awarded for savings).
- **Preferred Currency Settings (`SettingsPage.jsx`):**
  - Added `preferred_currency` selector (`INR`, `USD`, `EUR`, `GBP`) with clear explanation that changes are blocked (`409 Conflict`) once financial records exist and no FX conversion is performed.

### 2. Verification Results
- **Frontend Unit Tests (`npm test`):** `26 passed`, `0 failed` (`817.9056 ms`).
- **Frontend Production Build (`npm run build`):** `✓ 2442 modules transformed`, `✓ built in 21.02s`.

---

## Milestone 2.2 — Stage 3: Budget Integration, End-to-End QA, Accessibility & Stabilization

**Date:** 2026-12-24  
**Status:** Completed (Live Vite proxy E2E workflows A–G, code/accessibility/bundle-leak audits, 26 frontend unit tests, production build, 41 backend pytest tests, and Alembic checks passed; interactive Chrome DevTools visual QA blocked by host missing `DevToolsActivePort`)

### 1. Summary of Verification
- **Live Vite Proxy E2E (`http://localhost:5173/api/v1/...` -> FastAPI -> MySQL 8):**
  - Verified all workflows A–G: currency preference changes before/after financial records (`200` -> `409`), category create/archive/restore/delete-with-reassignment, archived category transaction block (`422`), `client_request_id` replay (`201` same ID) and conflict (`409`), cross-month refund (`Nov` expense `500.00` + `Dec` refund `200.00` -> `Dec` net expenses `-200.00`, `net_cash_flow == 10200.00`), monthly budget `is_configured: true`, savings goal completion & reopen on contribution delete (`completed` -> `active`), `400.00` contribution separated from expenses (`available_after_expenses_and_savings == 9800.00`), 12-month analytics, `GET /dashboard/summary` privacy isolation, cross-user `404`, and deleting goal with contributions (`204`).
  - **Finding noted:** `fk_budget_tx_user_category` / `fk_cat_budget_user_category` `ON DELETE RESTRICT` blocks raw SQL `DELETE FROM users` cascade unless `budget_transactions` and `category_budgets` are deleted first (preserving category history integrity).
- **Code & Bundle Audit:** Zero `localStorage`, `parseFloat`, or `console.log` occurrences in `frontend/src/features/budget/`; full `aria-label` coverage across controls/charts; `0` secret leaks in `frontend/dist/assets/*.js`.
- **Automated Tests & Build:**
  - `npm test`: `26 passed`, `0 failed` (`1670.7357 ms`).
  - `npm run build`: `✓ 2442 modules transformed`, `✓ built in 26.79s`.
  - `pytest -v`: `41 passed`, `0 failed` in `42.45s`.
  - `alembic current`: `6d75fdbc0aba (head)`; `alembic check`: `No new upgrade operations detected.`
- **Browser Visual QA (`1440×900`, `768×1024`, `390×844`):** Blocked — Chrome remote debugging (`DevToolsActivePort`) and `playwright` are unavailable on the host.

---

## Milestone 2.3 — Stage 1: Backend Dashboard Wellness Projection & Opt-In Preference

**Date:** 2026-12-24  
**Status:** Completed (Backend pytest suite and Alembic upgrade/downgrade/check verified)

### 1. Summary of Implemented Work
- **Dashboard Wellness Projection (`app/schemas/dashboard.py`, `app/services/dashboard_service.py`):**
  - Extended `DashboardSummaryOut` with `wellness_today: { has_mood_checkin, mindfulness_minutes_today, breathing_sessions_today }` for `resolved_date`.
  - Enforced strict privacy: `mood_level`, `journal_note`, `emotion_tags`, and all financial fields are never queried or returned by `GET /api/v1/dashboard/summary`.
- **Opt-In Budget Dashboard Preference (`app/models/user.py`, `app/schemas/auth.py`, `app/schemas/user.py`, `alembic/versions/28552d122820_add_show_budget_on_dashboard_pref.py`):**
  - Added `show_budget_on_dashboard` (`Boolean`, `server_default=text("0")`) to `user_preferences`, `UserPreferenceOut`, and `UserPreferencesUpdate`.

### 2. Verification Results
- **Alembic:** Verified `upgrade head`, `downgrade -1`, re-`upgrade head` to `28552d122820 (head)`, and `alembic check` (`No new upgrade operations detected.`).
- **Backend Pytest (`pytest -v` on `softhour_planner_test`):** `43 passed`, `0 failed` in `56.19s` (`test_dashboard.py` + `test_users.py` + full regression suite).

---

## Milestone 2.3 — Stage 2: Frontend Dashboard Widgets & Settings Toggle

**Date:** 2026-12-24  
**Status:** Completed (Frontend unit tests, code-split production build, and bundle secret check verified)

### 1. Summary of Implemented Work
- **Wellness Dashboard Widget (`WellnessSummaryCard.jsx`, `dashboardHelpers.js`, `HomeDashboardPage.jsx`):**
  - Displays `water_today_ml` / `daily_water_goal_ml`, `+250 ml` quick-add, non-sensitive mood check-in status (`"Checked in"` / `"Not checked in yet"` — never `mood_level` or `journal_note`), `mindfulness_minutes_today`, and `breathing_sessions_today`, with link to `/wellness`.
- **Opt-In Budget Dashboard Widget (`BudgetOverviewWidget.jsx`, `dashboardHelpers.js`, `HomeDashboardPage.jsx`):**
  - Default (`show_budget_on_dashboard === false`): renders a calm navigation card to `/budget` with **zero** `/budget/summary` API calls.
  - Opt-in (`show_budget_on_dashboard === true`): independently fetches `GET /api/v1/budget/summary?year=&month=` using the dashboard's timezone-resolved date, renders high-level monthly aggregates only (never transaction descriptions/notes), isolates loading/error/retry state, and supports one-click `Hide` with optimistic state clearing and rollback on error.
- **Settings Synchronization (`SettingsPage.jsx`):**
  - Added `"Show Budget Overview on Home Dashboard"` toggle with privacy note, synchronized via `AuthContext.setPreferencesOnUser`.

### 2. Verification Results
- **Frontend Unit Tests (`npm test`):** `30 passed`, `0 failed` (`2635.8469 ms`).
- **Frontend Production Build (`npm run build`):** `✓ 2445 modules transformed`, `✓ built in 49.06s`; `0` secret leaks in `frontend/dist/assets/*.js`.

---

## Milestone 2.3 — Stage 3: End-to-End QA, Accessibility & Stabilization

**Date:** 2026-12-24  
**Status:** Completed (Live Vite proxy E2E, React component rendering tests, 32 frontend tests, production build, bundle secret check, 43 backend pytest tests, and Alembic checks passed; interactive Chrome DevTools visual QA blocked by host missing `DevToolsActivePort`)

### 1. Summary of Verification
- **Defect Discovered & Fixed (`BudgetOverviewWidget.jsx`):** Added `role="alert"` to the isolated budget-widget error banner so screen readers announce widget-level fetch errors immediately.
- **Component & Integration Tests (`dashboardComponents.test.js`, `dashboardHelpers.test.js`):**
  - Added `esbuild` + `react-dom/server` component rendering tests for `WellnessSummaryCard` (verifying water, `aria-valuenow`, `"Checked in"`, mindfulness minutes/sessions, and exclusion of `mood_level` and `journal_note`) and `BudgetOverviewWidget` (verifying default-off `"Private"` navigation card with no financial figures).
- **Live Vite Proxy E2E (`http://localhost:5173/api/v1/...` -> FastAPI -> MySQL 8):**
  - Verified `show_budget_on_dashboard` defaults to `false`, `+250 ml` water, mood + breathing (`3` min, `1` session) reflected in `GET /dashboard/summary` without `mood_level` or `journal_note` or financial fields, opt-in `true` persisting across `POST /auth/login`, independent `GET /budget/summary`, and hiding back to `false`. Temporary test user cleaned up.
- **Automated Tests & Build:**
  - `npm test`: `32 passed`, `0 failed` (`2126.2833 ms`).
  - `npm run build`: `✓ 2445 modules transformed`, `✓ built in 40.94s`; `0` secret leaks in `frontend/dist/assets/*.js`.
  - `pytest -v`: `43 passed`, `0 failed` in `75.65s`.
  - `alembic current`: `28552d122820 (head)`; `alembic check`: `No new upgrade operations detected.`
- **Browser Visual QA (`1440×900`, `768×1024`, `390×844`):** Blocked — Chrome remote debugging (`DevToolsActivePort`) is unavailable on the host.

---

## Milestone 2.3 — Final Browser QA Completion (Microsoft Edge 159.0.4402.72)

**Date:** 2026-12-24  
**Status:** Completed (Live browser visual, keyboard accessibility, network-request, and error-isolation QA passed across Desktop, Tablet, and Mobile in both Cozy Meadow and Twilight Plum)

### 1. Summary of Browser QA
- **Browser & Method:** Microsoft Edge `159.0.4402.72` (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`) driven via Playwright in a temporary isolated environment (`scratch\pw_venv`) with fresh browser contexts.
- **Viewports & Themes Verified:** `1440×900`, `768×1024`, and `390×844` in both Cozy Meadow (`data-theme="light"`) and Twilight Plum (`data-theme="dark"`), all with `scrollWidth <= clientWidth` (zero horizontal overflow) and visually inspected via captured PNG screenshots.
- **Live Network & Workflow Checks:** Confirmed `0` `/api/v1/budget/summary` requests when `show_budget_on_dashboard` is `false`; quick-add `+250 ml` water refresh (`250 ml -> 500 ml`); Settings `#settings-show-budget-dashboard` keyboard `Space` toggle + save; fresh `/budget/summary` request on opt-in (`₹12,500.00`, `₹3,200.00`, `₹9,300.00`) without private transaction descriptions or mood notes; `Hide` clearing state + `500` preference rollback; and isolated `500` `/budget/summary` `role="alert"` + `Retry` recovery without breaking the rest of the dashboard.

---

## Milestone 2.4 — Stage 1: Backend Recurring Events & Exception Model

**Date:** 2026-12-24  
**Status:** Completed (Backend recurrence model, exception overrides, DST-safe occurrence expansion, dashboard integration, and Alembic migration verified)

### 1. Schema & Migration
- Extended `CalendarEvent` (`calendar_events`) with `recurrence_frequency` (`none`, `daily`, `weekly`, `monthly`, `yearly`), `recurrence_interval`, `recurrence_days_of_week`, `recurrence_end_date`, and `recurrence_count`, plus check constraints (`ck_cal_event_rec_interval`, `ck_cal_event_rec_count`) and unique composite key `uq_cal_event_user_id` `(user_id, id)`.
- Created `CalendarEventException` (`calendar_event_exceptions`) with composite FK `(user_id, event_id) -> calendar_events(user_id, id)` (`ON DELETE CASCADE`) and unique key `uq_cal_exc_event_occ_date` `(event_id, occurrence_date)` supporting single-occurrence cancellations (`is_cancelled`) and field/time overrides.
- Generated and verified Alembic revision `ba620693b835_add_calendar_recurrence_and_exceptions.py` (`upgrade` -> `downgrade -1` -> `upgrade` -> `alembic check` clean).

### 2. Service, API & Dashboard Integration
- Implemented DST-safe local-to-UTC occurrence resolution (`_resolve_local_to_utc_dst_safe`), daily/weekly/monthly (month-end clamping)/yearly (leap-day clamping) expansion (`_iter_series_local_dates`), `get_expanded_events_in_range`, and 93-day `MAX_RANGE_DAYS` guard (`422 DATE_RANGE_TOO_LARGE`).
- Added `scope` (`this_occurrence` | `all_events`) and `occurrence_date` handling to `PATCH /api/v1/calendar/events/{event_id}` and `DELETE /api/v1/calendar/events/{event_id}` (missing scope returns `422 MISSING_RECURRENCE_SCOPE`).
- **Dashboard Integration:** Updated `dashboard_service.py` `events_today` to use `get_expanded_events_in_range`.

---

## Milestone 2.4 — Stage 2 (2A & 2B): Frontend Recurrence, Drag-and-Drop & Accessible Rescheduling

**Date:** 2026-12-24  
**Status:** Completed (Master retrieval API, recurrence form, scope-aware editing/deletion, month-grid drag-and-drop, accessible `Move to date`, unit tests, and production build verified)

### 1. Prerequisite & Frontend Implementation
- Added `GET /api/v1/calendar/events/{event_id}` in `backend/app/api/v1/calendar.py` and `get_master_event` in `calendar_service.py` so `all_events` edits/moves use master anchor timestamps rather than expanded occurrence timestamps.
- Extended `frontend/src/lib/dateUtils.js` with `addCalendarDays` and `diffCalendarDays` using UTC calendar-date math.
- Extended `frontend/src/features/calendar/calendarApi.js` with `getMasterEvent` and scope-aware `deleteEvent`.
- Added `calendarHelpers.js`, `RecurrenceScopeModal.jsx`, and `MoveEventModal.jsx`; updated `EventModal.jsx` with recurrence controls (`none`, `daily`, `weekly`, `monthly`, `yearly`, interval, weekday toggles, optional end date & count) and updated `CalendarPage.jsx` with month-grid drag-and-drop, `"Move to date"`, optimistic non-recurring moves with rollback, and `aria-live="polite"` status announcements.

### 2. Verification Results
- **Frontend targeted tests** (`dateUtils.test.js` + `calendarRecurrence.test.js`): `14 passed, 0 failed`.
- **Full frontend unit suite** (`npm test`): `42 passed, 0 failed`.
- **Production build** (`npm run build`): Succeeded (`2448 modules transformed` in `24.40s`).
- **Backend regression suite** (`pytest -v`): `55 passed, 0 failed`.
- **Live Browser QA (Microsoft Edge + Playwright):** Verified registration, event creation, drag-and-drop non-recurring move, keyboard `"Move to date"` single-occurrence & entire-series moves, simulated `500` error rollback, and `0` horizontal overflow at `1440×900`, `768×1024`, and `390×844` in Cozy Meadow (`light`); Twilight Plum (`dark`) theme toggle did not switch `data-theme` to `dark` in the automated script run and remains unconfirmed visually.

---

## Milestone 3.1 — Stage 1: Reading Library Backend Database Foundation

**Date:** 2026-12-25  
**Status:** Completed (Models, composite ownership FKs, constraints, Alembic migration, and schema tests verified)

### 1. Models & Migration
- Created `backend/app/models/reading.py` defining `Book` (`books`), `BookQuote` (`book_quotes`), and `ReadingProgressLog` (`reading_progress_logs`), with composite ownership foreign keys `(user_id, book_id) -> books(user_id, id)` (`ON DELETE CASCADE`), check constraints (`ck_books_total_pages_pos`, `ck_books_current_le_total`, `ck_books_rating_range`), and indexes (`idx_books_user_status`, `idx_book_quotes_user_book`, `idx_reading_logs_user_date`, `idx_reading_logs_user_book_date`).
- Registered models in `backend/app/models/__init__.py`, `backend/app/db/base.py`, and `User.books` in `backend/app/models/user.py`.
- Generated and applied Alembic revision `f28e5fda7ef8_add_reading_library_tables.py` (parent `ba620693b835`).

### 2. Verification
- Added `backend/tests/test_reading_models.py` (`3` schema/constraint/cascade tests).
- Verified `alembic current` (`f28e5fda7ef8 (head)`) and `alembic check` (`No new upgrade operations detected.`).

---

## Milestone 3.1 — Stage 2: Reading Library Backend Services, APIs & Garden Integration

**Date:** 2026-12-25  
**Status:** Completed (Book CRUD, progress history, explicit lifecycle, quotes, Garden `+25 GP` & reading achievements, summary API, and full backend regression verified)

### 1. Implementation
- Created `backend/app/schemas/reading.py`, `backend/app/services/reading_service.py`, and `backend/app/api/v1/reading.py`; registered `reading_router` in `backend/app/api/v1/router.py`.
- Extended `backend/app/services/garden_service.py` (`REWARD_POINTS["book_complete"] = 25`, `books_completed` achievement progress via immutable `reading_complete:%` events) and `backend/app/db/seed.py` (`first-book-completed` `+15 GP`, `avid-reader` `+50 GP`).
- Documented `/api/v1/reading/*` contracts in `docs/API_SPECIFICATION.md`.

### 2. Verification
- Added `backend/tests/test_reading.py` covering CRUD, filtering/pagination, cover URL validation, progress corrections/concurrency, explicit lifecycle, `+25 GP` & achievement idempotency/rollback, quotes, summary privacy, and cross-user isolation.

---

## Milestone 3.1 — Stage 3 & Stage 4: Reading Library Frontend, QA, Stabilization & Documentation

**Date:** 2026-12-25  
**Status:** Completed (Reading Library UI, Dashboard preview, stale-request/duplicate-submit guards, accessibility & responsive Browser QA, and full backend/frontend verification)

### 1. Frontend & Dashboard Implementation
- Created `frontend/src/features/reading/` (`readingApi.js`, `readingHelpers.js`, `ReadingLibraryPage.jsx`, `ReadingSummaryCards.jsx`, `BookCard.jsx`, `BookFormModal.jsx`, `BookDetailDrawer.jsx`, `ReadingProgressSection.jsx`, `ReadingHistory.jsx`, `QuotesSection.jsx`).
- Wired `/reading` in `router.jsx` and `moduleRegistry.js`; integrated `ReadingPreviewCard.jsx` into `HomeDashboardPage.jsx` with independent `GET /api/v1/reading/summary` fetching, isolated error/retry state, and privacy sanitization.

### 2. Stage 4 Stabilization & Polish
- Wrapped `reading_service.update_progress` `db.commit()` in explicit `try/except: db.rollback(); raise`.
- Added `listRequestIdRef` / `detailRequestIdRef` stale-response guards and duplicate-mutation guards in `ReadingLibraryPage.jsx`.
- Added concurrent completion (`ThreadPoolExecutor`) and timezone-boundary monthly statistics tests in `backend/tests/test_reading.py`.

### 3. Verification
- **Backend (`pytest -v`):** All tests passing (including `5` `test_reading.py` + `3` `test_reading_models.py`).
- **Frontend (`npm test` & `npm run build`):** All tests passing and production Vite build clean.
- **Live Browser QA (Microsoft Edge + Playwright):** Verified CRUD, search/filter/sort, progress & signed corrections, quotes, explicit completion `+GP` toast, dashboard privacy, keyboard/focus behavior, and zero horizontal overflow at `1440×900`, `768×1024`, and `390×844` in Cozy Meadow and Twilight Plum.

---

## Milestone 3.2 — Stage 1: Goals & Vision Board Backend Database Foundation

**Date:** 2026-12-25  
**Status:** Completed (Models, composite & SET NULL foreign keys, constraints, Alembic migration, and schema tests verified)

### 1. Models & Migration
- Created `backend/app/models/goal.py` defining `Goal` (`goals`), `GoalMilestone` (`goal_milestones`), and `VisionBoardItem` (`vision_board_items`), using `archived_at` to preserve active/completed `status` on archive/restore.
- Finalized `Task.goal_id` FK (`fk_tasks_goal_id -> goals.id ON DELETE SET NULL`) and added `Habit.goal_id` (`fk_habits_goal_id -> goals.id ON DELETE SET NULL`, `idx_habits_user_goal`).
- Generated and applied Alembic revision `8c3cabfabe86_add_goals_and_vision_board_tables.py` (parent `f28e5fda7ef8`).

### 2. Verification
- Verified isolated test-DB `upgrade` -> `downgrade f28e5fda7ef8` -> `upgrade 8c3cabfabe86` cycle, `alembic current` (`8c3cabfabe86 (head)`), `alembic check`, and `backend/tests/test_goal_models.py`.

---

## Milestone 3.2 — Stage 2: Goals & Vision Board Backend Services, APIs, Cross-Module & Garden Integration

**Date:** 2026-12-25  
**Status:** Completed (Goals, Milestones, Vision Board APIs, Task/Habit `goal_id` associations, Garden `+30 GP` + `dream-builder` `+20 GP` rewards, and 73 passing backend tests)

### 1. Schemas, Services & API Routes
- Created `backend/app/schemas/goal.py` with strict `http`/`https` URL validation (`cover_image_url`, `image_url`), date-order validation (`target_date >= start_date`), and Milestone/Vision Board reorder request validation.
- Created `backend/app/services/goal_service.py` and `backend/app/services/vision_board_service.py`:
  - Full Goal CRUD, filtering (`status`, `horizon`, `category`, `q`, `include_archived`, `archived_only`), sorting, pagination, and non-sensitive `GET /goals/summary`.
  - Archive/restore via `archived_at` preserving prior `active`/`completed` `status` (0 GP).
  - Milestone CRUD, reordering, and completion/reopen (`0 GP`; milestone progress mode computes `round(completed / total * 100)` without auto-completing the goal).
  - Explicit goal completion (`+30 GP` once via `goal_complete:{goal.id}`) and `dream-builder` (`+20 GP`, `criteria_type="goals_completed"`, `criteria_target=1`) in `garden_service.py` & `seed.py` within atomic transactions.
- Enabled same-user `goal_id` validation on Tasks (`backend/app/services/task_service.py`) and Habits (`backend/app/schemas/habit.py`, `backend/app/services/habit_service.py`).
- Exposed and registered `/api/v1/goals/*` and `/api/v1/vision-board/*` in `backend/app/api/v1/goals.py` and `backend/app/api/v1/router.py`.

### 2. Verification
- Added `backend/tests/test_goals.py` (7 comprehensive tests covering CRUD/filters/isolation, archive/restore status preservation, milestone progress & no auto-complete, Garden rewards & summary, concurrent MySQL InnoDB completion & rollback integrity, Vision Board URL/reorder/`SET NULL`, and Task/Habit `goal_id` associations).
- **Targeted pytest (`22 passed`):** `test_goals.py`, `test_goal_models.py`, `test_tasks.py`, `test_habits.py`, `test_garden.py`, `test_seed.py`.
- **Full backend suite (`pytest -v`):** `73 passed, 0 failed`.
- **Schema check (`alembic check`):** `No new upgrade operations detected.`

---

## Milestone 3.2 — Stage 3: Goals & Vision Board Frontend Implementation (Pending Review / Stage 4)

**Date:** 2026-12-25  
**Status:** Implemented & Verified (Pending Stage 3 Review before Stage 4 Final QA)

### 1. Frontend Components & Integrations
- Created `frontend/src/features/goals/` (`goalsApi.js`, `goalsHelpers.js`, `GoalsVisionPage.jsx`, `GoalsOverview.jsx`, `GoalCard.jsx`, `GoalFormModal.jsx`, `GoalDetailDrawer.jsx`, `MilestoneList.jsx`, `VisionBoard.jsx`, `VisionBoardCard.jsx`, `VisionBoardFormModal.jsx`, `goals.test.js`).
- Wired `/goals` in `frontend/src/app/router.jsx` and `frontend/src/app/moduleRegistry.js`.
- Added optional Goal selectors and goal badges to `TasksPage.jsx`, `TaskFormModal.jsx`, `TaskDetailDrawer.jsx`, `TaskRow.jsx`, `HabitsPage.jsx`, `HabitFormModal.jsx`, and `HabitCard.jsx`.
- Created `frontend/src/features/dashboard/components/GoalsPreviewCard.jsx` and integrated it into `HomeDashboardPage.jsx` with independent loading/error/retry states and privacy sanitization.

### 2. Verification
- **Frontend tests (`npm test`):** `52 passed, 0 failed` (including 5 new test suites in `src/features/goals/goals.test.js`).
- **Production build (`npm run build`):** `vite build` succeeded (`GoalsVisionPage-DtyvwaKg.js` 41.37 kB).
- **Live Browser QA (Microsoft Edge + Playwright):** Verified goal/milestone CRUD, milestone reordering, goal completion (`+30 GP`), Vision Board broken-image fallback & reordering, Task & Habit Goal linking, Dashboard privacy, keyboard focus, and zero horizontal overflow across `1440×900`, `768×1024`, and `390×844` in both Cozy Meadow (`light`) and Twilight Plum (`dark`).

### 3. Known Limitations
- Vision Board and Milestone drag/reorder rely on `position_asc` / custom sort order when no Vision Board filters are active, with accessible Up/Down button controls provided alongside pointer drag-and-drop on Vision Board cards.

---

## Milestone 3.2 — Stage 4: Final QA, Accessibility, Stabilization & Documentation

**Date:** 2026-12-25  
**Status:** Completed (Full backend/frontend regression, accessibility fixes, live Edge Playwright E2E QA across all 6 viewport/theme combinations, and production build verified)

### 1. Accessibility & Stabilization Fixes
- Updated `frontend/src/components/ui/Input.jsx` to render `hint` helper text, `aria-invalid`, and `aria-describedby` linking validation error and hint text to inputs.
- Added `ArrowLeft`/`ArrowRight` keyboard navigation to the `Goals` / `Vision Board` `tablist` in `frontend/src/features/goals/GoalsVisionPage.jsx`.

### 2. Final Verification
- **Backend (`pytest -v`):** `76 passed, 0 failed` (`alembic current`: `8c3cabfabe86 (head)`, `alembic check`: `No new upgrade operations detected.`).
- **Frontend (`npm test` & `npm run build`):** `52 passed, 0 failed`; `vite build` succeeded cleanly.
- **Live Browser QA (Microsoft Edge + Playwright):** Verified manual/milestone modes, mode switching preserving `manual_progress_pct`, milestone create/complete/reopen/reorder/delete, goal complete/reopen/archive/restore/delete, Vision Board URL validation/fallback/linking/unlinking/reorder/delete, Task & Habit Goal linking/unlinking, Dashboard `GoalsPreviewCard` privacy and isolated retry, keyboard `Tab`/`ArrowRight`/`Escape`, and zero horizontal overflow at `1440×900`, `768×1024`, and `390×844` in both Cozy Meadow (`light`) and Twilight Plum (`dark`).

### 3. Known Limitations
- Vision Board reordering is enabled only when sorted by `position_asc` (`Custom Order`) with no active Goal or Theme filters; the UI displays an explicit notice when filters or alternative sorts are active.

---

## Milestone 3.3 — Stage 1: Growth Garden Expansion Backend Catalog, Slot & Seasonal Foundation

**Date:** 2026-12-25  
**Status:** Completed (Models, seasonal constraints, Alembic migration `a710a47e1d52`, expanded idempotent seed catalog, and full backend test verification)

### 1. Schema, Migration & Seed
- Added `GardenProfile.season_theme` (`VARCHAR(20)`, NOT NULL, default `'meadow'`, `ck_garden_profiles_season_theme`) and `GardenItemCatalog.season` (`VARCHAR(20)`, NOT NULL, default `'all'`, `ck_garden_items_season`) in `backend/app/models/garden.py`.
- Generated and verified Alembic revision `a710a47e1d52_add_garden_seasonal_theme_and_catalog_season.py` (parent `8c3cabfabe86`).
- Expanded `GARDEN_ITEMS_SEED` in `backend/app/db/seed.py` with 5 seasonal decorations (`spring-cherry-blossom`, `summer-firefly-jar`, `autumn-mushroom-cluster`, `winter-snowdrop`, `winter-frost-crystal`) for 13 total catalog items.
- Expanded `ACHIEVEMENTS_SEED` with 6 new achievements (`blooming-grove`, `curated-meadow`, `garden-decorator`, `dedicated-planner`, `habit-keeper-30`, `vision-architect`) for 14 total achievements (Stage 2 will implement `items_unlocked` / `items_placed` evaluators).

### 2. Verification
- Verified `alembic upgrade head` -> `downgrade 8c3cabfabe86` -> `upgrade head`, `alembic current` (`a710a47e1d52 (head)`), and `alembic check`.
- Verified `backend/tests/test_seed.py` and full `pytest -v` (`77 passed, 0 failed`).

---

## Milestone 3.3 — Stage 2: Backend Services, Seasonal Preferences & Achievement Evaluation

**Date:** 2026-12-25  
**Status:** Completed (Seasonal preferences API, 11 placement slots with atomic swap/replace, `items_unlocked` & `items_placed` evaluators, and full backend test suite verified)

### 1. API & Service Updates
- Added `PATCH /api/v1/garden/preferences` (`GardenPreferencesUpdate` / `GardenPreferencesOut`) and exposed `season_theme` in `GardenOverviewOut` (`GET /api/v1/garden`) and `season` in `GardenItemOut`.
- Expanded `PERMITTED_SLOT_POSITIONS` to 11 slots (`left-1`, `left-2`, `center`, `right-1`, `right-2`, `canopy-1`, `canopy-2`, `sky-1`, `sky-2`, `foreground-1`, `foreground-2`) and required `slot_position` when `is_placed=True`.
- Implemented atomic row-locked (`FOR UPDATE`) placement/swap/replace in `garden_service.update_item_placement` (swaps when moving a placed item into an occupied slot; unplaces previous occupant when placing an unplaced item into an occupied slot; rolls back on failure).
- Extended `_compute_achievement_progress` with `items_unlocked` (distinct `UserGardenItem` rows) and `items_placed` (distinct placed `decoration` items, excluding `flower`/`seed`) and evaluated achievements on placement.

### 2. Verification
- Added 4 comprehensive tests in `backend/tests/test_garden.py` covering seasonal preferences, all 11 slots, swap/replace/unplace, concurrent MySQL InnoDB slot placement + rollback, and all 6 expanded achievements.
- **Backend (`pytest -v`):** `81 passed, 0 failed` (`alembic current`: `a710a47e1d52 (head)`, `alembic check`: `No new upgrade operations detected.`).

---

## Milestone 3.3 — Stage 3: Frontend Growth Garden Expansion (Pending Review / Stage 4)

**Date:** 2026-12-25  
**Status:** Implemented & Verified (Pending Stage 3 Review before Stage 4 Final QA)

### 1. Frontend Components & Artwork
- Created `frontend/src/assets/illustrations/GardenItemArtwork.jsx` (`GardenItemIcon`, `GardenItemSceneSprite`, `KNOWN_ASSET_KEYS`) providing distinct SVG artwork for all 13 catalog items.
- Created `frontend/src/features/garden/SeasonalGardenScene.jsx` implementing the 5 selectable seasonal atmospheres (`meadow`, `spring`, `summer`, `autumn`, `winter`) and interactive 11-slot customization panel (`left-1`, `left-2`, `center`, `right-1`, `right-2`, `canopy-1`, `canopy-2`, `sky-1`, `sky-2`, `foreground-1`, `foreground-2`) with occupancy preview and swap/replace feedback.
- Upgraded `GardenTreeSvg.jsx`, `gardenApi.js`, `gardenHelpers.js`, `GardenShop.jsx`, and `GrowthGardenPage.jsx` with `PATCH /garden/preferences` persistence, inventory filters (ownership, category, season), 14-achievement display, and `ArrowLeft`/`ArrowRight` tab navigation.

### 2. Verification
- **Frontend tests (`npm test`):** `54 passed, 0 failed` (including 4 test suites in `gardenHelpers.test.js`).
- **Production build (`npm run build`):** `vite build` succeeded (`GrowthGardenPage-Qnv4JnnZ.js` 19.27 kB).
- **Live Browser QA (Microsoft Edge + Playwright):** Verified all 5 seasonal themes + reload persistence, Shake Tree, 11-slot placement/replacement/unplacement, 13-item inventory filters, 14 achievements, Dashboard mini-card compatibility, keyboard focus, and zero horizontal overflow across `1440×900`, `768×1024`, and `390×844` in Cozy Meadow and Twilight Plum.

---

## Milestone 3.3 — Stage 4: Final QA, Accessibility & Stabilization

**Date:** 2026-12-25  
**Status:** Completed (Pointer-based 11-slot QA, seasonal & placement rollback, reduced-motion, accessibility, 6 viewport/theme screenshots, and full backend/frontend regression verified)

### 1. Stabilization Fixes
- Added `pointer-events-none` on placed decoration groups inside `GardenTreeSvg.jsx` when `customizeMode` is active so decorative SVG paths never intercept slot-marker clicks.
- Added `shakeTimerRef` unmount cleanup in `GrowthGardenPage.jsx`.
- Added Stage 4 tests in `gardenHelpers.test.js` covering `LeafParticles` reduced-motion, `customizeMode` pointer isolation, and `busyItemId` duplicate-submission guards.

### 2. Final Verification
- **Frontend (`npm test` & `npm run build`):** `55 passed, 0 failed`; `vite build` succeeded cleanly.
- **Backend (`pytest -v`):** `81 passed, 0 failed` (`alembic current`: `a710a47e1d52 (head)`, `alembic check`: `No new upgrade operations detected.`).
- **Live Browser QA (Microsoft Edge + Playwright):** Verified pointer clicks on all 11 SVG slot markers, swap persistence across reload, simulated 500 error recovery/rollback for both placement and seasonal preferences, reduced-motion (`reduced_motion="reduce"`), `ArrowRight` tablist navigation, 14 achievements, 5 seasonal scene screenshots, and 6 viewport/theme combinations (`1440×900`, `768×1024`, `390×844` × Cozy Meadow & Twilight Plum) with zero horizontal overflow and `page_errors: []`.

---

## Milestone 3.4 — Stage 1: Backend Foundation (Account Security, Sleep Tracking & Task Duration)

**Date:** 2026-12-25  
**Status:** Completed (Backend models, migration, APIs, tests, and documentation verified)

### 1. Summary of Changes
- **Account Security (`/api/v1/auth`):** Added `POST /api/v1/auth/change-password`, `GET /api/v1/auth/sessions`, and `DELETE /api/v1/auth/sessions/{session_id}` backed by the existing `RefreshSession` model, Argon2 hashing, current-session cookie resolution, transactional session revocation, and strict user isolation.
- **Task Estimated Duration:** Added nullable `tasks.estimated_minutes` (`INT UNSIGNED`, `ck_tasks_estimated_minutes_positive`) across `Task`, `TaskCreate`, `TaskUpdate`, `TaskOut`, and `task_service.py` while preserving all existing task and Garden reward behaviors.
- **Sleep Tracking (`/api/v1/wellness/sleep`):** Added `SleepLog` (`sleep_logs` table with `(user_id, sleep_date)` uniqueness, check constraints, and IANA timezone-aware sleep-date derivation), plus `GET /wellness/sleep`, `GET /wellness/sleep/summary`, `POST /wellness/sleep`, `PATCH /wellness/sleep/{sleep_id}`, and `DELETE /wellness/sleep/{sleep_id}` (`0 GP`, excluded from `/dashboard/summary`).
- **Alembic Migration:** Added reversible revision `696a1e9a23b6_add_task_estimated_minutes_and_sleep_.py` (parent `a710a47e1d52`).

### 2. Verification
- **Alembic:** Verified `upgrade head` (`a710a47e1d52 -> 696a1e9a23b6`), `downgrade a710a47e1d52`, re-`upgrade head`, `alembic current` (`696a1e9a23b6 (head)`), and `alembic check` (`No new upgrade operations detected.`).
- **Backend (`pytest -v`):** `84 passed, 0 failed` (including new tests `test_change_password_sessions_and_revocation`, `test_task_estimated_minutes_crud_and_validation`, and `test_sleep_logs_overnight_timezone_validation_and_isolation`).

---

## Milestone 3.4 — Stage 2: Frontend Integration (Account Security, Dashboard Quick-Add, Calendar Week View & Wellness Sleep Tracker)

**Date:** 2026-12-25  
**Status:** Completed (Frontend components, unit tests, production build, live Edge Playwright QA, and documentation verified)

### 1. Summary of Changes
- **Account Security (`SettingsPage.jsx`, `AccountSecuritySection.jsx`, `apiClient.js`, `AuthContext.jsx`):** Implemented Change Password form (with show/hide controls, policy validation, and `revoke_current_session` option) and Active Sessions list with current-session badge and confirmation-gated session revocation.
- **Dashboard Quick-Add & Task Duration (`HomeDashboardPage.jsx`, `TaskFormModal.jsx`, `TaskDetailDrawer.jsx`, `TaskRow.jsx`, `taskHelpers.js`):** Added inline quick-add task input with Enter submission and validation on Today's Top Tasks, plus optional `estimated_minutes` (`1..10080`, `step={1}`) input and human-friendly duration formatting (`30 min`, `1 hr`, `1 hr 30 min`).
- **Calendar Week View & Suggestions (`CalendarPage.jsx`, `WeekViewGrid.jsx`, `calendarSuggestions.js`, `EventModal.jsx`, `dateUtils.js`):** Added Month/Week view toggle, 7-day responsive Week View with previous/next week navigation, Today shortcut, drag-and-drop rescheduling, and optional dismissible Habit/Wellness scheduling suggestions that pre-fill `EventModal` only upon explicit user action.
- **Wellness Sleep Tracker (`WellnessPage.jsx`, `SleepTrackerPanel.jsx`, `SleepTrendChart.jsx`, `wellnessApi.js`, `sleepHelpers.js`):** Added dedicated private Sleep tab (separate from Breathing Sessions) with overnight bedtime/wake-up logging, server-returned duration display, edit/delete with confirmation, 14-day history, and lazy-loaded 7-day Recharts sleep duration chart.

### 2. Verification
- **Frontend tests (`npm test`):** `65 passed, 0 failed` (across 16 test files).
- **Production build (`npm run build`):** `vite build` succeeded cleanly (`SleepTrendChart-CWrwf9_U.js` 2.44 kB).
- **Live Browser QA (Microsoft Edge + Playwright):** Verified Dashboard quick-add, Task `estimated_minutes` (`1 hr 30 min`), Calendar Week View (7 cells + Habit/Wellness suggestions + dismissal + Schedule modal), Wellness Sleep Tracker (`7 hr 45 min` + weekly chart), Settings password change & Active Sessions, and zero horizontal overflow (`page_errors: []`) across `1440×900`, `768×1024`, and `390×844` in Cozy Meadow and Twilight Plum.

---

## Milestone 3.4 — Stage 3: Final Integration QA, Security Review, Accessibility & Stabilization

**Date:** 2026-12-26  
**Status:** Completed (Full 10-module QA, cross-user isolation, accessibility stabilization, 6-combination × 10-page Edge Playwright matrix, and final regression verified)

### 1. Stabilization Fixes
- Added `role="tablist"`, `role="tab"`, `aria-selected`, `tabIndex`, and `ArrowLeft`/`ArrowRight` keyboard navigation to `WellnessPage.jsx` section tabs.
- Updated `docs/FRONTEND_ARCHITECTURE.md` to reflect JavaScript (JSX) and `.js` API modules instead of TypeScript.

### 2. Final Verification
- **Backend (`pytest -v`):** `84 passed, 0 failed` (`alembic current`: `696a1e9a23b6 (head)`, `alembic check`: `No new upgrade operations detected.`).
- **Frontend (`npm test` & `npm run build`):** `65 passed, 0 failed`; `vite build` succeeded cleanly.
- **Live Browser & API QA (Microsoft Edge + Playwright):** Executed all 6 viewport/theme combinations (`1440×900`, `768×1024`, `390×844` × Cozy Meadow & Twilight Plum) across all 10 major pages (60 checks, `0` overflow failures, `page_errors: []`), verified cross-user `404` isolation across 7 resource types, verified Wellness tablist `ArrowRight` and Modal `Escape` keyboard behavior, and verified simulated `500` error handling on Sleep creation.

---

## Milestone 4.1 — Stage 1: Backend Data Export Foundation

**Date:** 2026-12-27  
**Status:** Completed (JSON, CSV, and ZIP bundle export endpoints, formula-injection protection, bounded streaming, and tests verified)

### 1. Summary of Changes
- Created `backend/app/services/export_service.py` with bounded-memory `yield_per(500)` queries + `SpooledTemporaryFile` streaming, exact `Decimal` string serialization, ISO 8601 UTC/date serialization, `sanitize_csv_cell` formula-injection protection, and `manifest.json` ZIP bundling across all 10 modules (24 CSV collections).
- Created `backend/app/api/v1/export.py` and registered `export_router` in `backend/app/api/v1/router.py` exposing `GET /api/v1/export/json`, `GET /api/v1/export/csv?module=...`, and `GET /api/v1/export/bundle?format=zip` with `Content-Disposition`, `X-Content-Type-Options: nosniff`, and `Cache-Control: no-store`.
- Created `backend/tests/test_export.py` covering auth, cross-user isolation, all-module completeness, secret exclusion, exact decimal strings, calendar master/exception preservation, read-only Garden history, CSV formula escaping, invalid module/format `422`s, and mid-export DB failure handling.

### 2. Verification
- **Targeted export tests (`pytest tests/test_export.py -v`):** `4 passed, 0 failed`.
- **Full backend (`pytest -v`):** `88 passed, 0 failed` (`alembic current`: `696a1e9a23b6 (head)`, `alembic check`: `No new upgrade operations detected.`).

---

## Milestone 4.1 — Stage 2: Frontend Data Export Integration

**Date:** 2026-12-27  
**Status:** Completed (Settings Export My Data UI, Blob download utility, unit tests, production build, and 6-combination Edge Playwright QA verified)

### 1. Summary of Changes
- Added `apiDownload` in `frontend/src/lib/apiClient.js` for authenticated binary/Blob downloads with token refresh and normalized API error handling (without parsing CSV/ZIP responses as JSON).
- Created `frontend/src/features/settings/exportHelpers.js` (`EXPORT_CSV_MODULES` matching all 24 backend `CSV_MODULE_SPECS` keys, `extractFilenameFromContentDisposition`, `triggerBlobDownload` with object URL cleanup) and `frontend/src/features/settings/exportApi.js`.
- Created `frontend/src/features/settings/DataExportSection.jsx` and integrated it into `SettingsPage.jsx` with independent loading states (`Download JSON`, `Download CSV`, `Download ZIP`), disabled CSV action until a valid module is selected, preserved module selection on error, and accessible `role="alert"` / `role="status"` feedback.
- Created `frontend/src/features/settings/dataExport.test.js` and registered it in `frontend/package.json`.

### 2. Verification
- **Frontend tests (`npm test`):** `69 passed, 0 failed` (including 4 test suites in `dataExport.test.js`).
- **Production build (`npm run build`):** `vite build` succeeded cleanly.
- **Live Browser QA (Microsoft Edge + Playwright):** Verified real authenticated downloads through the Vite proxy (`softhour-export-2026-12-27.json` 4,970 bytes, `softhour-export-tasks-2026-12-27.csv` 120 bytes, `softhour-export-2026-12-27.zip` 5,942 bytes), initial CSV button disabled state, simulated `500` error preserving CSV selection, and zero horizontal overflow (`page_errors: []`) across all 6 viewport/theme combinations (`1440×900`, `768×1024`, `390×844` × Cozy Meadow & Twilight Plum).

---

## Milestone 4.1 — Stage 3: Final QA, Security Review & Stabilization

**Date:** 2026-12-27  
**Status:** Completed (Cross-format consistency across all 24 CSV collections, 401 refresh-retry download, security isolation, 6-combination Edge matrix, and full regression suites verified)

### 1. Verification
- **Cross-Format & Security Audit:** Verified `export_version: "1.0"`, all 24 individual CSV exports matching ZIP `manifest.json` record counts, `401` unauthenticated rejections, cross-user isolation, `X-Content-Type-Options: nosniff` + `Cache-Control: no-store`, read-only Garden totals (`35 GP` unchanged), and zero exported data in `localStorage`/`sessionStorage`.
- **Browser QA (Microsoft Edge + Playwright):** Verified `401 -> refreshSession() -> retry` JSON download, `page_errors: []`, and zero horizontal overflow across all 6 viewport/theme combinations (`1440×900`, `768×1024`, `390×844` × Cozy Meadow & Twilight Plum).
- **Backend (`pytest -v`):** `88 passed, 0 failed` (`alembic current`: `696a1e9a23b6 (head)`, `alembic check`: `No new upgrade operations detected.`).
- **Frontend (`npm test` & `npm run build`):** `69 passed, 0 failed`; `vite build` succeeded cleanly.

---

## Milestone 4.2 — Stage 1: Unified Backend Search API

**Date:** 2026-12-27  
**Status:** Completed (`GET /api/v1/search`, strict privacy boundaries, wildcard escaping, and 92-test backend suite verified)

### 1. Summary of Changes
- Created `backend/app/schemas/search.py`, `backend/app/services/search_service.py`, and `backend/app/api/v1/search.py`, and registered `search_router` in `backend/app/api/v1/router.py`.
- Implemented `GET /api/v1/search?q=<query>&limit=5` with `2..100` trimmed query length validation, `1..10` per-category limit, SQL LIKE wildcard escaping (`%`, `_`, `\`), deterministic ordering, and strict `user_id == current_user.id` scoping across Tasks, Habits, Calendar master events, Reading books (excluding `personal_notes`), Goals, and Vision Board items.
- Excluded Budget, Mood, Sleep, Wellness, Reading `personal_notes`, and auth/session fields.
- Created `backend/tests/test_search.py` and updated `docs/API_SPECIFICATION.md`.

### 2. Verification
- **Targeted search tests (`pytest tests/test_search.py -v`):** `4 passed, 0 failed`.
- **Full backend (`pytest -v`):** `92 passed, 0 failed` (`alembic current`: `696a1e9a23b6 (head)`, `alembic check`: `No new upgrade operations detected.`).


---

## Milestone 4.2 — Stage 2: Frontend Command Palette, Navigation & Quick Actions

### Overview
Implemented the global accessible `Ctrl/Cmd + K` Command Palette (`frontend/src/features/command-palette/`), sidebar/mobile trigger buttons in `AppShell.jsx` and `Sidebar.jsx`, and safe query-parameter / hash quick-action entry points across all target modules, integrating with the Stage 1 `GET /api/v1/search?q=<query>&limit=5` endpoint.

### Key Files Created / Modified
- **Created:**
  - `frontend/src/features/command-palette/searchApi.js`: `searchApi.search({ query, limit = 5, signal })` wrapping `apiClient.get("/search?...", { signal })` with query trimming and length guard (`< 2` chars returns empty payload without network request).
  - `frontend/src/features/command-palette/commandRegistry.js`: Static command catalog (10 module routes, 11 quick actions, theme & reduced-motion toggles), `filterStaticCommands`, `buildSearchResultGroups`, `shouldOpenCommandPalette` (suppresses `Ctrl/Cmd + K` in `input`/`textarea`/`select`/`contentEditable` and open `[role="dialog"][aria-modal="true"]`), and `getNextActiveIndex`.
  - `frontend/src/features/command-palette/CommandPaletteModal.jsx`: Accessible `role="dialog"` / `role="combobox"` / `role="listbox"` modal with `300ms` debounced search, `AbortController` + `requestSeqRef` stale-response guard, `Escape` focus restoration, transient state cleanup on close, and theme/reduced-motion persistence via `usersApi.updatePreferences`.
  - `frontend/src/features/command-palette/commandPalette.test.js`: 5 unit tests covering `searchApi`, `commandRegistry`, `shouldOpenCommandPalette`, `getNextActiveIndex`, and `buildSearchResultGroups`.
- **Modified:**
  - `frontend/src/components/layout/AppShell.jsx`: Mounted lazy-loaded `CommandPaletteModal`, single `window` `keydown` shortcut listener, and mobile header search trigger button.
  - `frontend/src/components/layout/Sidebar.jsx`: Added desktop `"Quick jump... ⌘K"` trigger button.
  - Quick-action query-param/hash consumers (consuming only handled parameters with `{ replace: true }` so browser refreshes do not re-trigger modals): `TasksPage.jsx` (`?action=create`), `HabitsPage.jsx` (`?action=create`), `CalendarPage.jsx` (`?action=create`), `BudgetPage.jsx` (`?action=create`), `ReadingLibraryPage.jsx` (`?action=create`), `GoalsVisionPage.jsx` (`?action=create`, `?tab=goals|vision`), `WellnessPage.jsx` (`?tab=water|mood|sleep|breathing|insights`), `GrowthGardenPage.jsx` (`?customize=1`), `DataExportSection.jsx` (`id="export-my-data-section"`), and `SettingsPage.jsx` (`#export`).
  - `frontend/package.json`: Registered `commandPalette.test.js` in `npm test`.
  - `docs/DEVELOPMENT_ROADMAP.md` & `docs/FRONTEND_ARCHITECTURE.md`: Documented Milestone 4.2 Stage 2 completion and `features/command-palette/` structure.

### Verification Results
- **Frontend (`npm test` & `npm run build`):** `74 passed, 0 failed`; `vite build` succeeded cleanly (`CommandPaletteModal` code-split into `CommandPaletteModal-BcTaZvlK.js`, `7.15 kB`).
- **Backend (`alembic` & `pytest -v`):** `92 passed, 0 failed`; `alembic current` at `696a1e9a23b6 (head)`, `alembic check` clean (`No new upgrade operations detected.`).
- **Live Browser QA (Microsoft Edge + Playwright):** Verified `Ctrl/Cmd + K` suppression inside inputs, `Ctrl/Cmd + K` open + `Escape` close & focus restoration, 1-char search suppression + 2+ char live `/api/v1/search` rendering, quick actions & refresh safety (`/tasks?action=create`, `/wellness?tab=sleep`, `/garden?customize=1`), theme toggle, zero `page_errors`, and zero horizontal overflow (`scrollWidth === innerWidth`) across all 6 viewport/theme combinations (`1440×900`, `768×1024`, `390×844` in Cozy Meadow and Twilight Plum).


---

## Milestone 4.2 — Stage 3: Final QA, Security Review, Accessibility & Stabilization

### Overview
Completed the end-to-end Stage 3 audit and stabilization pass for Milestone 4.2 (Command Palette, Navigation & Quick Actions), fixing five verified edge-case defects discovered during code inspection and live Edge Playwright QA.

### Defects Found & Fixed
1. **`AppShell.jsx` — Focus restoration skipped on close:** `LazyCommandPaletteModal` previously unmounted immediately when `paletteOpen` turned `false`, preventing its `isOpen` cleanup from restoring focus to the invoking element. Added `paletteMounted` state so the lazy-loaded modal remains mounted after first open while toggling `isOpen`.
2. **`CommandPaletteModal.jsx` — Missing modal Tab/Shift+Tab focus trap, detached-element fallback, and active-option scroll sync:** Added `Tab`/`Shift+Tab` focus trapping inside `dialogRef`, guarded focus restoration with `prevEl.isConnected && !prevEl.disabled` (falling back safely to `<main>`/`document.body`), and synced `scrollIntoView({ block: "nearest" })` for keyboard navigation.
3. **`GoalsVisionPage.jsx` — Invalid query parameter re-trigger:** Guarded `setSearchParams(next, { replace: true })` with a `changed` flag so unsupported `action`/`tab` values are ignored safely without redundant history updates.
4. **`WellnessPage.jsx` — Unrecognized `tab` parameter cleanup:** Avoided calling `setSearchParams` when `tab` is not in `TABS`, preserving unconsumed query parameters cleanly.
5. **`SettingsPage.jsx` — `#export` hash consumption:** Consumed `#export` via `navigate(\`${location.pathname}${location.search}\`, { replace: true })` after scrolling to `#export-my-data-section`, leaving ordinary anchor hashes untouched.
6. **Regression test added:** Added explicit `Alt+Ctrl+K` suppression test in `frontend/src/features/command-palette/commandPalette.test.js`.

### Final Verification Results
- **Frontend (`npm test` & `npm run build`):** `74 passed, 0 failed`; `vite build` succeeded cleanly (`CommandPaletteModal-CMk3hyQy.js`, `7.95 kB`).
- **Backend (`alembic` & `pytest -v`):** `92 passed, 0 failed`; `alembic current` at `696a1e9a23b6 (head)`, `alembic check` clean (`No new upgrade operations detected.`).
- **Live Browser QA (Microsoft Edge + Playwright):** Verified all keyboard/focus rules (including `Tab` trap and `Escape` focus restoration), all 6 search categories (`aurora`), 1-char/blank suppression, two-user isolation (User A vs User B + logout/login), all 11 quick actions, unrelated query param preservation, `#export` hash consumption, all 10 primary routes, theme & reduced-motion persistence + 500 error rollback, and all 6 viewport/theme matrix combinations (`1440×900`, `768×1024`, `390×844` × Cozy Meadow & Twilight Plum) with `0` page errors and `scrollWidth === innerWidth`.


---

## Milestone 4.3 — Stage 1: PWA Foundation Implementation

### Overview
Implemented the foundational Progressive Web App (PWA) infrastructure for Softhour Planner using `vite-plugin-pwa` (`^2.0.0`) with Workbox `generateSW`, `registerType: "prompt"`, a Cozy Meadow web app manifest, a cohesive sage-leaf icon family, and strict `NetworkOnly` API privacy exclusion.

### Key Changes
- **Dependency (`frontend/package.json`):** Added `"vite-plugin-pwa": "^2.0.0"` to `devDependencies` (uses `workbox-build@7.4.1` / `workbox-window@7.4.1`).
- **Icons (`frontend/public/`):** Created SVG sources (`icon.svg`, `icon-maskable.svg`) and verified PNG assets (`pwa-192x192.png` `192×192`, `pwa-512x512.png` `512×512`, `pwa-maskable-512x512.png` `512×512`, `apple-touch-icon.png` `180×180`).
- **Manifest & Workbox (`frontend/vite.config.js`):** Configured `VitePWA` with `strategies: "generateSW"`, `registerType: "prompt"`, `cleanupOutdatedCaches: true`, `clientsClaim: false`, `skipWaiting: false`, `navigateFallback: "/index.html"` with `navigateFallbackDenylist: [/^\/api\//, /^\/docs/, /^\/redoc/, /^\/openapi\.json/]`, selective shell precaching (excluding `vendor-recharts` and lazy feature chunks), and `NetworkOnly` for all `/api/` requests.
- **HTML & Registration (`frontend/index.html`, `frontend/src/main.jsx`):** Added PWA/Apple meta tags and icon links while preserving zero-flash theme initialization; registered `virtual:pwa-register` (`registerSW({ immediate: false })`) strictly in `import.meta.env.PROD`.

### Verification Results
- **Frontend (`npm test`):** `74 passed, 0 failed`.
- **Production Build (`npm run build`):** `vite build` succeeded cleanly (`dist/manifest.webmanifest` `0.53 kB`, `dist/sw.js`, `dist/workbox-92fdc701.js`, `17` precached entries / `382.09 KiB`).
- **Live Preview Verification (Microsoft Edge + Playwright on `vite preview`):** Verified active SW registration at scope `/`, `manifest.webmanifest` HTTP `200`, `0` `/api/` entries in Cache Storage, and `0` `pageerror`s.


---

## Milestone 4.3 — Stage 2: Offline Experience, Connectivity Indicator, Install App & Update UX

### Overview
Implemented Stage 2 of Milestone 4.3: live connectivity indicator (`ConnectivityBanner`), offline/network API error normalization (`apiClient.js`), prompt-based service worker update banner (`PwaUpdateBanner` + `pwaUpdateStore.js`), and the **Install App** section in Settings (`InstallAppSection.jsx` + `usePwaInstall.js`).

### Key Files Created / Modified
- **Created:**
  - `frontend/src/features/pwa/useOnlineStatus.js`: `getInitialOnlineStatus` and `useOnlineStatus` subscribing to `online`/`offline` events with reconnect timer cleanup.
  - `frontend/src/features/pwa/ConnectivityBanner.jsx`: Accessible `role="status"` / `aria-live="polite"` offline & temporary reconnect banner using Cozy Meadow / Twilight Plum tokens and `reducedMotion`.
  - `frontend/src/features/pwa/pwaUpdateStore.js`: `createPwaUpdateStore`, `pwaUpdateStore`, and `hasActiveFormEditing` supporting `"Update now"`, `"Later"` dismissal without activating waiting workers, and form-edit deferral.
  - `frontend/src/features/pwa/PwaUpdateBanner.jsx`: Accessible waiting-worker update prompt banner mounted in `AppShell.jsx`.
  - `frontend/src/features/pwa/usePwaInstall.js`: `detectInstallEnvironment` and `usePwaInstall` handling `beforeinstallprompt`, `appinstalled`, standalone detection, and iOS/Safari/desktop fallbacks.
  - `frontend/src/features/pwa/InstallAppSection.jsx`: **Install App** card integrated into `SettingsPage.jsx`.
  - `frontend/src/features/pwa/pwaStage2.test.js`: 4 unit tests covering `normalizeNetworkError`, `apiRequest` HTTP/network separation, `pwaUpdateStore` lifecycle, and install/online helpers.
- **Modified:**
  - `frontend/src/lib/apiClient.js`: Added `normalizeNetworkError` and wrapped `fetch()` in `refreshSession`, `apiRequest`, and `apiDownload` without swallowing `AbortError` or misclassifying HTTP 401/403/404/422/500 responses.
  - `frontend/src/main.jsx`: Connected `registerSW({ immediate: false, onNeedRefresh })` to `pwaUpdateStore.markNeedRefresh`.
  - `frontend/src/components/layout/AppShell.jsx`: Mounted `ConnectivityBanner` and `PwaUpdateBanner`.
  - `frontend/src/features/settings/SettingsPage.jsx`: Added `<InstallAppSection />` below `<DataExportSection />`.
  - `frontend/package.json`: Registered `pwaStage2.test.js` in `npm test`.

### Verification Results
- **Frontend (`npm test` & `npm run build`):** `78 passed, 0 failed`; `vite build` succeeded cleanly (`precache 17 entries (387.46 KiB)`).
- **Live Browser QA (Microsoft Edge + Playwright):** Verified offline banner, reconnect banner, honest offline mutation failure (no false success, no replay on reconnect), Command Palette (`Ctrl+K`), Settings **Install App** + **Data Export** sections, `0` `page_errors`, and `scrollWidth === innerWidth` across all 6 viewport/theme combinations (`1440×900`, `768×1024`, `390×844` in Cozy Meadow and Twilight Plum).


---

## Milestone 4.3 — Stage 3: Final QA, Cache Privacy Audit, Update Lifecycle & Stabilization

### Overview
Completed the Stage 3 final QA, cache privacy audit, real two-build service-worker update lifecycle verification, active form-editing safeguard verification, and 6-matrix responsive/theme audit for Milestone 4.3.

### Defect Found & Fixed
- **`pwaUpdateStore.js` & `PwaUpdateBanner.jsx` — Inline form-edit detection on Settings:** When a user edited an inline `<form>` (e.g., `#settings-display-name`) and then clicked `"Update now"`, `document.activeElement` moved to the banner button before `hasActiveFormEditing()` ran. Added `trackFormActivity()` in `pwaUpdateStore.js` (wired in `PwaUpdateBanner.jsx`) to track dirty `<form>` elements via `input`/`change` and clear on `submit`/`reset` or unmount.

### Verification Results
- **Frontend (`npm test` & `npm run build`):** `78 passed, 0 failed`; `vite build` succeeded cleanly (`precache 17 entries (388.10 KiB)`).
- **Authenticated Cache Privacy (Edge + Playwright against production `dist/` + live backend):** Navigated all 10 modules and downloaded JSON export; `caches.keys()` contained only `workbox-precache-v2-...`, `softhour-assets-v1`, `softhour-font-styles-v1`, `softhour-font-files-v1` with `0` `/api/` entries; `localStorage` contained only `softhour_theme` and `softhour_reduced_motion`; `indexedDB` contained only `workbox-expiration`.
- **Logout & Offline Privacy:** Confirmed offline reload and offline direct navigation to `/tasks` after logout redirect to `/login` without exposing private data, and failed offline mutations are never replayed upon reconnection.
- **Real SW Update Lifecycle (Build A → Build B):** Verified waiting-worker detection, `"Later"` dismissal without reload, `"Update now"` deferral during both modal task creation and inline Settings editing, and single-reload activation after saving Settings.
- **6-Matrix Browser QA:** Verified `0` `page_errors` and `scrollWidth === innerWidth` across `1440×900`, `768×1024`, and `390×844` in Cozy Meadow and Twilight Plum.


---

## Milestone 4.4 — Stage 1: Repository Hygiene, Production Configuration & Containerization

### Overview
Implemented the Stage 1 production deployment foundation: expanded `.gitignore` and initialized local Git on `main`, added production fail-fast configuration validation in `backend/app/core/config.py`, created `.env.production.example`, authored `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `Caddyfile`, `docker-compose.yml`, and `docs/PRODUCTION_DEPLOYMENT.md`.

### Key Files Created / Modified
- **Created:** `.env.production.example`, `backend/Dockerfile`, `backend/.dockerignore`, `backend/tests/test_config.py`, `frontend/Dockerfile`, `frontend/.dockerignore`, `frontend/nginx.conf`, `Caddyfile`, `docker-compose.yml`, `docs/PRODUCTION_DEPLOYMENT.md`.
- **Modified:** `.gitignore`, `backend/app/core/config.py`, `docs/DEVELOPMENT_ROADMAP.md`.

### Verification Note
- Docker is not installed on this Windows host, so `docker build` and `docker compose up` runtime checks are deferred until Docker is available in CI or on the deployment host.


---

## Milestone 4.4 — Stage 2: Production Security, Rate Limiting, Backups & Recovery

### Overview
Implemented authentication rate limiting with trusted-proxy client IP resolution, privacy-safe structured JSON logging with request correlation, and MySQL backup/restore automation with encryption, off-host checksum verification, retention pruning, and recovery runbooks.

### Key Files Created / Modified
- **Created:** `backend/app/core/rate_limit.py`, `backend/app/core/logging.py`, `backend/tests/test_rate_limit.py`, `backend/tests/test_logging.py`, `scripts/backup_mysql.sh`, `scripts/restore_mysql.sh`, `docs/BACKUP_AND_RECOVERY.md`.
- **Modified:** `backend/app/core/config.py`, `backend/app/core/exceptions.py`, `backend/app/api/v1/auth.py`, `backend/app/main.py`, `backend/tests/conftest.py`, `docs/PRODUCTION_DEPLOYMENT.md`, `docs/DEVELOPMENT_ROADMAP.md`.


---

## Milestone 4.4 — Stage 3: GitHub Actions CI/CD, Container Build Validation & Gated Deployment

### Overview
Created `.github/workflows/ci.yml` (MySQL 8.0 service + Alembic migrations/check + `pytest`, frontend `npm ci`/`npm test`/`npm run build` + PWA artifact checks, and Docker Buildx image & Compose validation), `.github/workflows/deploy.yml` (manually triggered `production`-environment gated template), and `docs/CI_CD.md`. Updated `.dockerignore` files to exclude `.sql`, `.dump`, `.key`, and `.pem`.


---

## Milestone 4.4 — Stage 4: Final Verification, Disaster Recovery Testing & Project Closure

### Final Verified Baseline
- **Backend (`pytest -v`):** `111 passed, 1 warning` (Starlette `BlockingPortal` deprecation warning).
- **Frontend (`npm test` & `npm run build`):** `78 passed, 0 failed`; `vite build` succeeded (`dist/manifest.webmanifest` `0.53 kB`, `dist/sw.js`, `dist/workbox-92fdc701.js`, `precache 17 entries (388.10 KiB)`).
- **Alembic (`alembic current` / `alembic check`):** `696a1e9a23b6 (head)`, `No new upgrade operations detected.`
- **Live MySQL 8.0 Disaster Recovery (`test_live_mysql_dr.py`):** Executed `scripts/backup_mysql.sh` (`mysqldump 8.0.46`) against disposable `softhour_dr_source` and `scripts/restore_mysql.sh` into `softhour_dr_target`, verifying SHA-256 checksum, `gzip -t`, `utf8mb4` data, `DECIMAL(19,4)` precision, and FK constraints (`LIVE_MYSQL_DR_PASSED`), plus `7` mocked script tests (`ALL_SCRIPT_TESTS_PASSED`). Added remote `ssh sha256sum` verification for `rsync` transfers in `scripts/backup_mysql.sh`.
- **YAML Validation:** `PyYAML` `safe_load` passed on `docker-compose.yml`, `.github/workflows/ci.yml`, and `.github/workflows/deploy.yml`.
- **Final Browser QA (Edge + Playwright):** All 10 primary routes, Command Palette, and all 6 viewport/theme combinations (`1440×900`, `768×1024`, `390×844` × Cozy Meadow & Twilight Plum) passed with `0` `page_errors` and `scrollWidth === innerWidth`.

### Remaining External Infrastructure & Pending Runtime Checks
- Docker Engine / Compose runtime, `age`/`gpg` encryption round-trip, `shellcheck`/`actionlint`, GitHub remote + runner execution, VPS + DNS + Caddy ACME HTTPS, and off-host S3/rsync target. **Production deployment has not occurred.**


---

## Milestone 5 — Stages 1–3: GitHub Repository, CI Verification & Zero-Cost Deployment Readiness

### Stage 1: GitHub Repository Baseline
- Created initial baseline commit `f67753b980e401b911e5cab0183d0e4f6112872f` (`306` audited files) on `main` and pushed to `https://github.com/aadi-dev246/softhour-planner`.

### Stage 2: GitHub Actions CI Verification
- Diagnosed initial MySQL CI service privilege error (`ci_user` lacked `CREATE DATABASE` permission for `softhour_planner_test` in `backend/tests/conftest.py`) and updated `.github/workflows/ci.yml` in commit `3300f3d95c4fe38b947ff3b13679eeece0dff7af`.
- Verified full green GitHub Actions CI run (`https://github.com/aadi-dev246/softhour-planner/actions/runs/52162842391`):
  - `Backend Tests & Migrations`: `success`
  - `Frontend Tests & Vite PWA Build`: `success`
  - `Docker Image & Compose Validation`: `success`

### Stage 3: Zero-Cost Deployment Readiness
- **Trusted Proxy Correction:** Replaced broad `172.16.0.0/12,10.0.0.0/8,127.0.0.1` in `.env.production.example` and `backend/Dockerfile` with the safe default `127.0.0.1`, added `test_resolve_client_ip_narrow_default_rejects_unrelated_private_networks` in `backend/tests/test_rate_limit.py`, and documented post-deployment proxy IP verification in `docs/PRODUCTION_DEPLOYMENT.md` and `docs/BACKUP_AND_RECOVERY.md`.
- **Zero-Cost Hosting & Future Infra Documentation:** Documented free static, backend, managed MySQL, tunnel, and trial limitations (Stage 3C) and future domain/DNS/VPS/firewall/HTTPS/migration/backup/monitoring requirements (Stage 3D) in `docs/PRODUCTION_DEPLOYMENT.md`, `docs/CI_CD.md`, and `docs/DEVELOPMENT_ROADMAP.md`.
- **Verification Results:**
  - Backend (`pytest tests -v`): `112 passed, 1 warning`
  - Frontend (`npm test` & `npm run build`): `78 passed, 0 failed`; Vite production build succeeded
  - Alembic (`alembic current` & `alembic check`): `696a1e9a23b6 (head)`, `No new upgrade operations detected.`
  - Secret hygiene: `git ls-files` contains only `.env.production.example`, `backend/.env.example`, and `frontend/.env.example` (no `.env` or `.env.production`).
  - Docker runtime on Windows host: Docker is not installed locally; multi-container runtime startup remains deferred until Docker Engine is available. **Production deployment has not occurred.**
