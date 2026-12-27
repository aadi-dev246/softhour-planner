# Softhour Planner — API Specification

**Base URL:** `/api/v1`  
**Content-Type:** `application/json`  
**Authentication:** `Authorization: Bearer <access_token>` (all endpoints except `/health`, `/auth/register`, `/auth/login`, `/auth/refresh`)

---

## 1. Conventions & Error Format

- **Timestamps:** ISO-8601 UTC (`2026-12-23T18:00:00Z`).
- **Dates:** `YYYY-MM-DD`.
- **Standard Error Response:**
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Invalid input parameters.",
      "details": [{ "field": "title", "issue": "Field required" }]
    }
  }
  ```
- **HTTP Status Codes:** `200 OK`, `201 Created`, `204 No Content`, `400 Bad Request`, `401 Unauthorized`, `404 Not Found`, `409 Conflict`, `422 Unprocessable Entity`.

---

## 2. Phase 1 Endpoints

### 2.1 Health
- `GET /health` → `200 OK` `{ "status": "ok", "database": "connected" }`

### 2.2 Authentication (`/auth`)
- **Token & Cookie Lifecycle:**
  - Short-lived JWT **Access Token** (`15` min default, `Authorization: Bearer <token>`, stored in memory only on the frontend).
  - Rotating JWT **Refresh Token** (`7` days default) stored as a SHA-256 hash in `refresh_sessions` and delivered in an `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth` cookie (`softhour_refresh_token`).
  - **CSRF Protection:** Cookie-authenticated `/auth/refresh` and `/auth/logout` require a double-submit `X-CSRF-Token` header matching the `softhour_csrf_token` cookie, plus `Origin` validation against `CORS_ORIGINS`.
  - **Reuse Detection:** Replaying an already-revoked refresh token revokes all active `refresh_sessions` for that user and returns `401`.
- `POST /auth/register`
  - Body: `{ name, email, password }` (email normalized lowercase; password hashed with Argon2id; creates `users`, `user_preferences`, `garden_profiles`, and `refresh_sessions` transactionally).
  - Returns `201 Created`: `{ access_token, token_type: "bearer", user: { id, email, display_name, avatar_key, is_active, created_at, preferences } }` and sets refresh + CSRF cookies.
- `POST /auth/login`
  - Body: `{ email, password }`
  - Returns `200 OK`: `{ access_token, token_type: "bearer", user }` and sets refresh + CSRF cookies. Invalid credentials return `401` with a uniform message.
- `POST /auth/refresh`
  - Requires `X-CSRF-Token` header + `softhour_refresh_token` cookie → rotates session and returns `200 OK`: `{ access_token, token_type: "bearer", user }`.
- `POST /auth/logout`
  - Requires `X-CSRF-Token` header when session cookies are present → revokes current session, clears cookies, and returns `204 No Content`.
- `GET /auth/me`
  - Requires Bearer access token → returns `200 OK` safe user profile (`UserOut`).

### 2.3 Users & Preferences (`/users`)
- `GET /users/me` → Returns current authenticated `UserOut` (profile + `preferences`, no secrets).
- `PATCH /users/me` → Updates `display_name` (2–100 chars), `avatar_key` (`^[a-z0-9_-]{2,50}$`). Extra/protected account fields (`id`, `email`, `password_hash`, `is_active`) are rejected with `422`.
- `PATCH /users/me/preferences` → Updates `theme` (`light | dark`), `week_start_day` (`monday | sunday`), `time_format` (`12h | 24h`), `timezone` (validated IANA timezone via `zoneinfo`), `reduced_motion` (`bool`), `daily_water_goal_ml` (`250..10000`).
- `POST /users/me/password` → *(Planned)* Body: `{ current_password, new_password }` → `204 No Content`.

### 2.4 Home Dashboard (`/dashboard`)
- `GET /dashboard/summary?date=YYYY-MM-DD`
  - Defaults `date` to today in the user's configured IANA timezone.
  - Aggregates in one user-scoped call:
    - `tasks_today`: `{ items, pending_count, completed_today_count }` (top 5 pending due today ordered by priority/due time).
    - `habits_today`: `{ items, completed_count, total_count }` (active habits with completion status for `date`).
    - `events_today`: today's overlapping calendar events in UTC ISO-8601 (`Z`).
    - `garden`: `{ total_points, tree_stage, stage_name, next_stage_points }`.
    - `weekly_consistency`: 7-day array `[{ date, day, habits_completed, tasks_completed, score }]`.
    - `daily_water_goal_ml`, `timezone`, `week_start_day`, `time_format` from `user_preferences`.

### 2.5 Habit Garden (`/habits`)
- `GET /habits?date=YYYY-MM-DD&include_archived=false`
  - Defaults `date` to today in the user's configured IANA timezone.
  - Returns habits with `completed_on_date`, `completed_count_on_date`, `last_7_days` boolean array, and `total_completions`.
- `POST /habits`
  - Body: `{ title, description?, frequency_type, custom_days?, target_per_day?, icon?, color? }` (`custom_days` required and normalized to `1..7` when `frequency_type == 'custom'`).
- `PATCH /habits/{habit_id}`
  - Updates habit fields or `is_archived` (`404` if not owned by current user).
- `DELETE /habits/{habit_id}` → `204 No Content`.
- `PUT /habits/{habit_id}/log`
  - Body: `{ date?: "YYYY-MM-DD", completed_count?: int, is_completed?: bool }` (at least one of `completed_count` or `is_completed` required).
  - Idempotent upsert on `(habit_id, log_date)` — repeated identical requests never toggle off an existing completion. Derives `is_completed` from `completed_count >= target_per_day` and returns `{ habit_id, date, completed_count, target_per_day, is_completed, newly_completed, reward_event_key }`.

### 2.6 Tasks (`/tasks`)
- `GET /tasks?filter=today|upcoming|all|completed&priority=&category=&search=`
  - `today` uses the user's configured IANA timezone (`status != 'done' AND due_date == user_today`).
- `POST /tasks`
  - Body: `{ title, notes?, status?, priority?, category?, due_date?, due_time?, goal_id? }` (non-null `goal_id` is rejected with `422` until Phase 3 Goals exists).
- `PATCH /tasks/{task_id}`
  - Updates fields or `status` (`todo | in_progress | done`). Transitioning to `done` sets `completed_at`; reopening clears `completed_at`; repeated updates while already `done` preserve the original `completed_at`. Returns `reward_event_key: "task_complete:{id}"` when `done`.
- `DELETE /tasks/{task_id}` → `204 No Content`.

### 2.7 Calendar (`/calendar`)
- `GET /calendar/events?start=ISO_DATETIME&end=ISO_DATETIME`
  - Returns `{ events, due_tasks }` for all events overlapping `[start, end]` (`start_at <= end_utc AND end_at >= start_utc`) plus tasks with `due_date` in the local date range.
  - Timezone-naive datetimes are interpreted in the user's configured IANA timezone; nonexistent or ambiguous DST local times return `422` (`INVALID_LOCAL_TIME` / `AMBIGUOUS_LOCAL_TIME`). All stored/returned timestamps are UTC ISO-8601 (`Z`).
- `POST /calendar/events`
  - Body: `{ title, description?, start_at, end_at, all_day?, color_tag?, category? }` (`end_at >= start_at`).
- `PATCH /calendar/events/{event_id}`
- `DELETE /calendar/events/{event_id}` → `204 No Content`.

### 2.8 Growth Garden (`/garden`)
- `GET /garden`
  - Returns `{ total_points, tree_stage, stage_name, season_theme, next_stage_points, last_shaken_at, catalog_items, unlocked_items, achievements, recent_events }`.
- `PATCH /garden/preferences`
  - Body: `{ season_theme: "meadow" | "spring" | "summer" | "autumn" | "winter" }` — updates the user's independent Garden scene theme (`0` GP).
- `POST /garden/shake`
  - Rate-limited (`5`s cooldown, `429 RATE_LIMITED`), awards `0` GP, updates `last_shaken_at`, and returns `{ message, shaken_at, tree_stage, total_points }`.
- `PATCH /garden/items/{item_id}/placement`
  - Body: `{ is_placed: boolean, slot_position?: "left-1" | "left-2" | "center" | "right-1" | "right-2" | "canopy-1" | "canopy-2" | "sky-1" | "sky-2" | "foreground-1" | "foreground-2" }` — atomic placement on an unlocked item (`404` if locked or unowned). Moving an already-placed item into an occupied slot swaps positions; placing an unplaced item into an occupied slot unplaces the previous occupant. Evaluates `garden-decorator` (`items_placed` for `decoration` category items only).

---

## 3. Phase 2 Wellness Endpoints (`/api/v1/wellness`)
- `GET /wellness/water?date=YYYY-MM-DD` → `{ date, daily_goal_ml, total_ml, entries }`
- `POST /wellness/water` (`201`) → `{ amount_ml (50..5000), date?, note? }` (0 GP)
- `PATCH /wellness/water/{entry_id}` → `{ amount_ml?, note? }`
- `DELETE /wellness/water/{entry_id}` → `204 No Content`
- `POST /wellness/water/migrate` → `{ items: [{ date, amount_ml }] }` — idempotent migration using `(user_id, migration_key)`
- `GET /wellness/moods?start=YYYY-MM-DD&end=YYYY-MM-DD` → list of `MoodEntryOut`
- `PUT /wellness/moods/{log_date}` → `{ mood_level, emotion_tags?, journal_note? }` (upserts single daily entry)
- `DELETE /wellness/moods/{log_date}` → `204 No Content`
- `GET /wellness/breathing?start=YYYY-MM-DD&end=YYYY-MM-DD` → `{ total_minutes, session_count, sessions }`
- `POST /wellness/breathing` (`201`) → `{ pattern ("box_breathing"|"4_7_8"|"calm_breath"|"energizing_breath"), duration_seconds (30..3600) }` (0 GP)
- `DELETE /wellness/breathing/{session_id}` → `204 No Content`
- `GET /wellness/summary?date=YYYY-MM-DD&days=7|30` → `{ date, timezone, daily_water_goal_ml, today_water_ml, today_mood, today_mindfulness_minutes, water_history, mood_trend, mindfulness_history }`

### 3.8 Personal Budget Planner (`/api/v1/budget`) — Milestone 2.2 Stage 1
All monetary amounts are stored as `DECIMAL(19,4)`, validated against currency scale (`INR`/`USD`/`EUR`/`GBP`), serialized as decimal strings, and strictly isolated per authenticated user (never exposed on `GET /dashboard/summary`).
- `GET /budget/summary?year=&month=` → Income, gross/refund/net expenses, `net_cash_flow`, `monthly_savings_contributed`, `available_after_expenses_and_savings`, `surplus_rate`, `goal_contribution_rate`, budget utilization, recent 5 transactions, and category breakdown.
- `GET /budget/analytics?year=&month=&months=6` → Multi-month Recharts series + current category breakdown.
- `GET /budget/categories?type=&include_archived=false`, `POST /budget/categories`, `PATCH /budget/categories/{id}`, `DELETE /budget/categories/{id}?reassign_to_category_id=` (atomic reassignment & allocation merge; `409` if referenced without reassignment).
- `GET /budget/transactions` (filters: `year`, `month`, `start_date`, `end_date`, `type`, `category_id`, `payment_method`, `search`, `sort` (`newest` | `oldest` | `highest_amount` | `lowest_amount`), `limit`, `offset`), `POST /budget/transactions` (supports `income`, `expense`, `refund` linked to `related_transaction_id`, and `client_request_id` idempotency with `409` on payload mismatch), `PATCH /budget/transactions/{id}`, `DELETE /budget/transactions/{id}`.
  - **Cross-Month Refund Accounting:** Refunds are recorded on their own `transaction_date` (cash-date semantics) so historical months remain immutable; in the refund's month, `total_refunds` reduces `total_expenses` (`gross_expenses - total_refunds`) and increases `net_cash_flow`, while `budget_utilization_percent` is clamped at `0.0` minimum when net expenses are `<= 0`.
- `GET /budget/monthly?year=&month=`, `PUT /budget/monthly/{year}/{month}` → Upserts `overall_limit` and `category_allocations`.
- `GET /budget/savings-goals`, `POST /budget/savings-goals`, `PATCH /budget/savings-goals/{id}`, `DELETE /budget/savings-goals/{id}`.
- `GET /budget/savings-goals/{id}/contributions`, `POST /budget/savings-goals/{id}/contributions`, `PATCH /budget/savings-goals/{id}/contributions/{cid}`, `DELETE /budget/savings-goals/{id}/contributions/{cid}` (contributions excluded from expenses; auto-updates goal `completed`/`active` status).

### Reading Library (`/api/v1/reading`, Milestone 3.1)
- `GET /reading/summary` → Non-sensitive `currently_reading_count`, `completed_count`, `want_to_read_count`, `paused_count`, `pages_read_this_month` (signed monthly delta in user timezone), and up to 2 `currently_reading` summaries (excludes `personal_notes`, quotes, and log notes).
- `GET /reading/books` (filters: `status`, `q`, `sort` (`updated_desc` | `title_asc` | `created_desc`), `page`, `page_size`) → `{ items, total, page, page_size, summary }`.
- `POST /reading/books` → Create book (`201`, defaults `status="want_to_read"`, validates `http`/`https` `cover_image_url`, `current_page <= total_pages`; if created as `completed`, awards `+25 GP` once via `reading_complete:{book.id}`).
- `GET /reading/books/{book_id}` → `BookDetailOut` including `quotes` and `progress_logs`.
- `PATCH /reading/books/{book_id}` → Update metadata or explicit status transition; completing awards `+25 GP` once (`garden_award`) and evaluates `first-book-completed` (`+15 GP`) and `avid-reader` (`+50 GP`); reopening clears `completed_at` without revoking GP or achievements.
- `DELETE /reading/books/{book_id}` → `204 No Content` (cascades quotes/logs, preserves immutable `GardenPointEvent` history).
- `PUT /reading/books/{book_id}/progress` → Idempotent absolute `current_page` update + optional `note` (`422 PAGE_EXCEEDS_TOTAL` if `> total_pages`; never auto-completes; records signed `pages_read = new_page - previous_page` in `reading_progress_logs`).
- `POST /reading/books/{book_id}/quotes`, `DELETE /reading/books/{book_id}/quotes/{quote_id}` → Private quote management (`422 INVALID_PAGE_NUMBER` if `page_number > total_pages`).

### Goals & Vision Board (`/api/v1/goals`, `/api/v1/vision-board`, Milestone 3.2)
- `GET /goals/summary` → Non-sensitive `total_goals`, `active_goals`, `completed_goals`, `archived_goals`, `vision_board_items`, `average_active_progress_pct`, and `next_target_goal` preview.
- `GET /goals` (filters: `status`, `horizon` (`short_term` | `quarterly` | `yearly` | `life`), `category`, `q`, `include_archived`, `archived_only`, `sort` (`updated_desc` | `created_desc` | `target_date_asc` | `priority_desc` | `progress_desc` | `title_asc`), `page`, `page_size`) → `{ items, total, page, page_size, total_pages }`.
- `POST /goals` → Create goal (`201`, validates `http`/`https` `cover_image_url`, `target_date >= start_date`; if created with `status="completed"`, awards `+30 GP` once via `goal_complete:{goal.id}`).
- `GET /goals/{goal_id}` → `GoalDetailOut` including ordered `milestones`, `linked_tasks`, and `linked_habits`.
- `PATCH /goals/{goal_id}` → Update goal metadata or explicit `status` transition (`+30 GP` once when transitioning to `completed`; evaluates `dream-builder` `+20 GP`).
- `DELETE /goals/{goal_id}` → `204 No Content` (cascades `goal_milestones`, sets `goal_id = NULL` on linked tasks, habits, and vision board items, preserves `GardenPointEvent` history).
- `POST /goals/{goal_id}/complete`, `POST /goals/{goal_id}/reopen` → Idempotent explicit completion (`+30 GP` once) and reopening (`completed_at = NULL`, never revokes GP).
- `POST /goals/{goal_id}/archive`, `POST /goals/{goal_id}/restore` → Sets/clears `archived_at` while preserving active/completed `status` (0 GP).
- `POST /goals/{goal_id}/milestones`, `PATCH /goals/{goal_id}/milestones/reorder`, `PATCH /goals/{goal_id}/milestones/{milestone_id}`, `DELETE /goals/{goal_id}/milestones/{milestone_id}` → Milestone CRUD, reordering, and completion (`0 GP`; never auto-completes parent goal).
- `GET /vision-board` (filters: `goal_id`, `theme_group`, `sort` (`position_asc` | `created_desc` | `title_asc`)), `POST /vision-board`, `PATCH /vision-board/reorder`, `PATCH /vision-board/{item_id}`, `DELETE /vision-board/{item_id}` → Vision Board management with optional same-user `goal_id` association and `http`/`https` `image_url` validation.
- **Cross-Module Associations:** `POST/PATCH /tasks` and `POST/PATCH /habits` validate same-user `goal_id` ownership (`422 INVALID_GOAL_ASSOCIATION` on missing or cross-user goals).

## 4. Phase 3 Planned Endpoints (Architectural Reservation)
- All Phase 3 Reading, Goals, and Vision Board endpoints are now implemented.

---

## 5. Milestone 3.4 Stage 1 Endpoints (`696a1e9a23b6`)

### Account Security (`/api/v1/auth`)
- `POST /auth/change-password` → Verifies `current_password`, validates `new_password` strength, rejects unchanged passwords (`422 SAME_PASSWORD`), hashes with Argon2, transactionally revokes other active `RefreshSession` rows (preserving the current session by default, or revoking it when `revoke_current_session=true` and clearing cookies). Returns `{ message, revoked_sessions_count, current_session_preserved }`.
- `GET /auth/sessions` → Lists non-revoked, non-expired `RefreshSession` records for the authenticated user (`id`, `created_at`, `expires_at`, `last_used_at`, `is_current`). Never exposes `token_id`, `token_hash`, or JWTs.
- `DELETE /auth/sessions/{session_id}` → User-scoped idempotent revocation (`204 No Content`; `404` if missing or owned by another user). Clears auth cookies if the current session is revoked.

### Tasks (`/api/v1/tasks`)
- `POST /tasks`, `PATCH /tasks/{task_id}`, `GET /tasks` → Support optional nullable `estimated_minutes` (`1..10080`) on `TaskCreate`, `TaskUpdate`, and `TaskOut`.

### Sleep Tracking (`/api/v1/wellness/sleep`)
- `GET /wellness/sleep` (query `start`, `end`, `days=7`) → Returns `SleepHistoryResponse` (`logged_nights`, `average_duration_minutes`, `average_quality_rating`, `logs`, `trend`).
- `GET /wellness/sleep/summary` (query `date`, `days=7|30`) → Returns `SleepSummaryOut` with `latest_log` and `trend`.
- `POST /wellness/sleep` → Creates a sleep log (`bedtime_at`, `wake_at`, optional `sleep_date` defaulting to `wake_at` local date in user's IANA timezone, optional `quality_rating` `1..5`). Computes `duration_minutes` server-side; enforces `wake_at > bedtime_at`, `1..1440` min, and uniqueness per `(user_id, sleep_date)` (`409` on duplicate). Awards `0 GP`; not exposed on `/dashboard/summary`.
- `PATCH /wellness/sleep/{sleep_id}` → Updates sleep timestamps, `sleep_date`, or `quality_rating` with duration recalculation and conflict checking.
- `DELETE /wellness/sleep/{sleep_id}` → `204 No Content` (user-scoped `404` on cross-user access).

---

## 6. Phase 4 Data Export Endpoints (`M4.1 Stage 1`)
- `GET /api/v1/export/json` → Authenticated streaming download (`softhour-export-YYYY-MM-DD.json`, `application/json; charset=utf-8`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`) with `export_version: "1.0"`, `exported_at`, `timezone`, `account` (excluding all secrets/tokens), and `modules` across Tasks, Habits, Calendar (master events + exceptions), Budget (exact decimal strings), Reading, Goals & Vision Board, Wellness & Sleep, and Growth Garden (read-only).
- `GET /api/v1/export/csv?module=<module_name>` → Authenticated streaming CSV download (`softhour-export-<module>-YYYY-MM-DD.csv`, `text/csv; charset=utf-8`, `X-Content-Type-Options: nosniff`) with spreadsheet formula-injection protection (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`). Returns `422 UNSUPPORTED_EXPORT_MODULE` for invalid modules.
- `GET /api/v1/export/bundle?format=zip` → Authenticated streaming ZIP archive (`softhour-export-YYYY-MM-DD.zip`, `application/zip`) containing all 24 module CSVs plus `manifest.json` (`export_version`, `exported_at`, `timezone`, `account`, `included_files` with record counts, `relationships`, and `serialization_conventions`). Returns `422 UNSUPPORTED_EXPORT_FORMAT` for non-`zip` formats.

---

## 7. Phase 4 Unified Search Endpoint (`M4.2 Stage 1`)
- `GET /api/v1/search?q=<query>&limit=5` → Authenticated (`401` if unauthenticated) user-scoped search across 6 non-sensitive categories:
  - **Query Validation:** `q` trimmed to `2..100` non-whitespace characters (`422` otherwise); `limit` `1..10` (default `5`, `422` otherwise); SQL LIKE wildcards (`%`, `_`, `\`) escaped safely.
  - **Response (`{ query, results, total }`):**
    - `tasks`: `id`, `title`, `status`, `due_date`
    - `habits`: `id`, `title`, `frequency_type`
    - `calendar_events`: `id`, `title`, `start_at` (master records only, no recurrence expansion)
    - `reading_books`: `id`, `title`, `author`, `status` (searches `title` & `author`; excludes `personal_notes` & quotes)
    - `goals`: `id`, `title`, `status`
    - `vision_board_items`: `id`, `title`, `theme_group`
  - **Privacy Exclusions:** Never searches or returns Budget transactions, financial amounts, Mood journal notes/tags, Sleep logs, Water/Breathing logs, Reading `personal_notes`, or auth/session secrets.
