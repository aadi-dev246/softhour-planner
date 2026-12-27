# Softhour Planner — MySQL Database Schema

**Engine:** MySQL 8.0+ (InnoDB, `utf8mb4_unicode_ci`)  
**Migrations:** Managed via Alembic (`alembic/versions/`)

---

## 1. Entity-Relationship Overview

```text
users (1) ──── (1) user_preferences
  │
  ├──── (1) garden_profiles
  ├──── (N) garden_point_events
  ├──── (N) user_garden_items ──── (1) garden_items_catalog
  ├──── (N) user_achievements ──── (1) achievements_catalog
  │
  ├──── (N) habits ──── (N) habit_logs
  ├──── (N) tasks
  ├──── (N) calendar_events
  │
  ├── [Phase 2] ── (N) budget_categories / transactions / wellness_logs
  └── [Phase 3] ── (N) books / goals / vision_items
```

---

## 2. Phase 1 Core Tables

### 2.1 `users`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | PK, AUTO_INCREMENT | |
| `email` | `VARCHAR(255)` | UNIQUE, NOT NULL | Indexed |
| `password_hash` | `VARCHAR(255)` | NOT NULL | bcrypt hash |
| `display_name` | `VARCHAR(100)` | NOT NULL | |
| `avatar_key` | `VARCHAR(50)` | DEFAULT `'sprout'` | Botanical avatar identifier |
| `is_active` | `BOOLEAN` | DEFAULT `TRUE` | |
| `created_at` | `DATETIME(6)` | NOT NULL, DEFAULT CURRENT_TIMESTAMP(6) | |
| `updated_at` | `DATETIME(6)` | NOT NULL, ON UPDATE CURRENT_TIMESTAMP(6) | |

### 2.2 `user_preferences`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `user_id` | `BIGINT UNSIGNED` | PK, FK → `users.id` ON DELETE CASCADE | 1-to-1 with `users` |
| `theme` | `ENUM('light','dark')` | NOT NULL, DEFAULT `'light'` | Cozy Meadow / Twilight Plum |
| `week_start_day` | `ENUM('monday','sunday')` | NOT NULL, DEFAULT `'monday'` | |
| `time_format` | `ENUM('12h','24h')` | NOT NULL, DEFAULT `'12h'` | |
| `timezone` | `VARCHAR(64)` | NOT NULL, DEFAULT `'UTC'` | IANA timezone |
| `reduced_motion` | `BOOLEAN` | NOT NULL, DEFAULT `FALSE` | |
| `daily_water_goal_ml` | `INT UNSIGNED` | NOT NULL, DEFAULT `2000` | Used in Phase 2 Wellness |
| `updated_at` | `DATETIME(6)` | NOT NULL, ON UPDATE CURRENT_TIMESTAMP(6) | |

### 2.3 `habits`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | PK, AUTO_INCREMENT | |
| `user_id` | `BIGINT UNSIGNED` | FK → `users.id` ON DELETE CASCADE, INDEX | User isolation |
| `title` | `VARCHAR(120)` | NOT NULL | |
| `description` | `TEXT` | NULL | Intention/notes |
| `frequency_type` | `ENUM('daily','weekdays','weekends','custom')` | NOT NULL, DEFAULT `'daily'` | |
| `custom_days` | `JSON` | NULL | e.g. `[1,3,5]` (Mon/Wed/Fri) |
| `target_per_day` | `TINYINT UNSIGNED` | NOT NULL, DEFAULT `1` | |
| `icon` | `VARCHAR(40)` | NOT NULL, DEFAULT `'leaf'` | |
| `color` | `VARCHAR(20)` | NOT NULL, DEFAULT `'sage'` | Semantic theme color key |
| `is_archived` | `BOOLEAN` | NOT NULL, DEFAULT `FALSE` | |
| `created_at` | `DATETIME(6)` | NOT NULL | |
| `updated_at` | `DATETIME(6)` | NOT NULL | |

### 2.4 `habit_logs`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | PK, AUTO_INCREMENT | |
| `habit_id` | `BIGINT UNSIGNED` | FK → `habits.id` ON DELETE CASCADE | |
| `user_id` | `BIGINT UNSIGNED` | FK → `users.id` ON DELETE CASCADE, INDEX | Denormalized for fast user queries |
| `log_date` | `DATE` | NOT NULL | User's local calendar date |
| `completed_count` | `TINYINT UNSIGNED` | NOT NULL, DEFAULT `1` | |
| `is_completed` | `BOOLEAN` | NOT NULL, DEFAULT `TRUE` | |
| `created_at` | `DATETIME(6)` | NOT NULL | |
- **Unique Constraint:** `uq_habit_log_date (habit_id, log_date)`

### 2.5 `tasks`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | PK, AUTO_INCREMENT | |
| `user_id` | `BIGINT UNSIGNED` | FK → `users.id` ON DELETE CASCADE | |
| `goal_id` | `BIGINT UNSIGNED` | NULL | Reserved FK for Phase 3 Goals |
| `title` | `VARCHAR(200)` | NOT NULL | |
| `notes` | `TEXT` | NULL | |
| `status` | `ENUM('todo','in_progress','done')` | NOT NULL, DEFAULT `'todo'` | |
| `priority` | `ENUM('low','medium','high')` | NOT NULL, DEFAULT `'medium'` | |
| `category` | `VARCHAR(50)` | NULL | e.g., `'Personal'`, `'Work'`, `'Home'` |
| `due_date` | `DATE` | NULL | |
| `due_time` | `TIME` | NULL | |
| `completed_at` | `DATETIME(6)` | NULL | |
| `created_at` | `DATETIME(6)` | NOT NULL | |
| `updated_at` | `DATETIME(6)` | NOT NULL | |
- **Indexes:** `idx_tasks_user_status_due (user_id, status, due_date)`

### 2.6 `calendar_events`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | PK, AUTO_INCREMENT | |
| `user_id` | `BIGINT UNSIGNED` | FK → `users.id` ON DELETE CASCADE | |
| `title` | `VARCHAR(200)` | NOT NULL | |
| `description` | `TEXT` | NULL | |
| `start_at` | `DATETIME(6)` | NOT NULL | Stored in UTC |
| `end_at` | `DATETIME(6)` | NOT NULL | Stored in UTC |
| `all_day` | `BOOLEAN` | NOT NULL, DEFAULT `FALSE` | |
| `color_tag` | `VARCHAR(20)` | NOT NULL, DEFAULT `'sage'` | |
| `category` | `VARCHAR(50)` | NULL | |
| `created_at` | `DATETIME(6)` | NOT NULL | |
| `updated_at` | `DATETIME(6)` | NOT NULL | |
- **Indexes:** `idx_events_user_range (user_id, start_at, end_at)`

### 2.7 `refresh_sessions`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | PK, AUTO_INCREMENT | |
| `user_id` | `BIGINT UNSIGNED` | FK → `users.id` ON DELETE CASCADE, INDEX | Session owner |
| `token_id` | `VARCHAR(64)` | UNIQUE, NOT NULL | JWT `jti` identifier |
| `token_hash` | `VARCHAR(64)` | UNIQUE, NOT NULL | SHA-256 hex digest (no plaintext tokens) |
| `expires_at` | `DATETIME(6)` | NOT NULL, INDEX | UTC expiration timestamp |
| `revoked_at` | `DATETIME(6)` | NULL | Set on rotation, logout, or reuse detection |
| `last_used_at` | `DATETIME(6)` | NULL | Set when rotated |
| `created_at` | `DATETIME(6)` | NOT NULL, DEFAULT CURRENT_TIMESTAMP(6) | |

---

## 3. Growth Garden Tables (Phase 1)

### 3.1 `garden_profiles`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `user_id` | `BIGINT UNSIGNED` | PK, FK → `users.id` ON DELETE CASCADE | |
| `total_points` | `INT UNSIGNED` | NOT NULL, DEFAULT `0` | Monotonic cumulative GP |
| `tree_stage` | `TINYINT UNSIGNED` | NOT NULL, DEFAULT `1` | `1..5` |
| `season_theme` | `VARCHAR(20)` | NOT NULL, DEFAULT `'meadow'`, CHECK (`'meadow' \| 'spring' \| 'summer' \| 'autumn' \| 'winter'`) | Independent Garden scene theme (Milestone 3.3) |
| `last_shaken_at` | `DATETIME(6)` | NULL | Optional flavor timestamp |
| `updated_at` | `DATETIME(6)` | NOT NULL | |

### 3.2 `garden_point_events`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | PK, AUTO_INCREMENT | |
| `user_id` | `BIGINT UNSIGNED` | FK → `users.id` ON DELETE CASCADE | |
| `source_type` | `ENUM('task','habit','calendar','wellness','reading','goal','achievement')` | NOT NULL | |
| `source_id` | `BIGINT UNSIGNED` | NULL | |
| `event_key` | `VARCHAR(100)` | NOT NULL | Idempotency key |
| `points` | `INT UNSIGNED` | NOT NULL | Always positive |
| `description` | `VARCHAR(200)` | NOT NULL | Human-readable ledger entry |
| `created_at` | `DATETIME(6)` | NOT NULL | |
- **Unique Constraint:** `uq_garden_event_key (user_id, event_key)`

### 3.3 `garden_items_catalog` & `user_garden_items`
- `garden_items_catalog`: `id`, `slug` (UNIQUE), `name`, `category` (`'seed' | 'flower' | 'decoration'`), `season` (`VARCHAR(20)`, NOT NULL, DEFAULT `'all'`, CHECK `'all' | 'spring' | 'summer' | 'autumn' | 'winter'`), `unlock_points` (INT), `description`, `asset_key`. Seeded idempotently via `app/db/seed.py` (8 starter items + 5 seasonal items = 13 total).
- `user_garden_items`: `id`, `user_id` (FK), `item_id` (FK), `is_placed` (BOOLEAN), `slot_position` (VARCHAR(30), nullable — supports `left-1`, `left-2`, `center`, `right-1`, `right-2`, `canopy-1`, `canopy-2`, plus Stage 2 expansion slots `sky-1`, `sky-2`, `foreground-1`, `foreground-2`), `unlocked_at` (DATETIME). Unique `(user_id, item_id)`.

### 3.4 `achievements_catalog` & `user_achievements`
- `achievements_catalog`: `id`, `slug` (UNIQUE), `title`, `description`, `badge_icon`, `criteria_type`, `criteria_target`, `bonus_points`. Seeded idempotently via `app/db/seed.py` (5 starter + 3 Reading/Goals + 6 Milestone 3.3 expanded = 14 total).
- `user_achievements`: `id`, `user_id` (FK), `achievement_id` (FK), `unlocked_at` (DATETIME). Unique `(user_id, achievement_id)`.

---

## 4. Phase 2 Wellness Tables (Milestone 2.1)

### 4.1 `water_logs`
- `id` (`BIGINT UNSIGNED` PK), `user_id` (FK → `users.id` `ON DELETE CASCADE`), `log_date` (`DATE`), `amount_ml` (`INT UNSIGNED`), `logged_at` (`DATETIME(6)` UTC), `note` (`VARCHAR(200)` NULL), `migration_key` (`VARCHAR(80)` NULL), `created_at`, `updated_at`.
- **Indexes & Constraints:** `idx_water_logs_user_date (user_id, log_date)`, `uq_water_migration_key (user_id, migration_key)` (enforces idempotent `localStorage` migration per user & local date while allowing multiple normal entries with `NULL` `migration_key`).

### 4.2 `mood_entries`
- `id` (`BIGINT UNSIGNED` PK), `user_id` (FK → `users.id` `ON DELETE CASCADE`), `log_date` (`DATE`), `mood_level` (`ENUM('very_low','low','neutral','good','excellent')`), `emotion_tags` (`JSON` NULL), `journal_note` (`TEXT` NULL), `created_at`, `updated_at`.
- **Unique Constraint:** `uq_mood_entry_user_date (user_id, log_date)`.

### 4.3 `breathing_sessions`
- `id` (`BIGINT UNSIGNED` PK), `user_id` (FK → `users.id` `ON DELETE CASCADE`), `pattern` (`VARCHAR(40)`), `duration_seconds` (`INT UNSIGNED`), `local_date` (`DATE`), `completed_at` (`DATETIME(6)` UTC), `created_at`.
- **Index:** `idx_breathing_user_date (user_id, local_date)`.

---

## 5. Phase 2 Budget Tables (Milestone 2.2 — Added in `6d75fdbc0aba`)

- **`user_preferences.preferred_currency`:** `VARCHAR(3)` (`INR` default; allowlist `INR`, `USD`, `EUR`, `GBP`). Changes are blocked (`409`) if budget records exist.
- **`budget_categories`:** `id`, `user_id` (`CASCADE`), `name`, `type` (`income` | `expense`), `icon`, `color`, `is_default`, `is_archived`, timestamps. Constraints: `uq_budget_cat_user_type_name`, `uq_budget_cat_user_id`, `idx_budget_cat_user_type`.
- **`budget_transactions`:** `id`, `user_id` (`CASCADE`), `category_id`, `related_transaction_id` (self-FK for `refund` → `expense`), `type` (`income` | `expense` | `refund`), `amount` (`DECIMAL(19,4) > 0`), `currency`, `transaction_date` (`DATE`), `payment_method`, `description`, `notes`, `client_request_id`, `request_payload_hash`, timestamps. Composite FKs `(user_id, category_id)` (`RESTRICT`) and `(user_id, related_transaction_id)` (`RESTRICT`); `uq_budget_tx_client_req (user_id, client_request_id)`.
- **`monthly_budgets`:** `id`, `user_id` (`CASCADE`), `year` (`2000..2100`), `month` (`1..12`), `overall_limit` (`DECIMAL(19,4) >= 0`), `currency`, timestamps. Constraints: `uq_monthly_budget_user_ym`, `uq_monthly_budget_user_id`.
- **`category_budgets`:** `id`, `monthly_budget_id`, `user_id` (`CASCADE`), `category_id`, `allocated_amount` (`DECIMAL(19,4) >= 0`), timestamps. Composite FKs `(user_id, monthly_budget_id)` (`CASCADE`) and `(user_id, category_id)` (`RESTRICT`); `uq_cat_budget_month_cat`.
- **`savings_goals`:** `id`, `user_id` (`CASCADE`), `name`, `target_amount` (`DECIMAL(19,4) > 0`), `currency`, `target_date`, `icon`, `color`, `status` (`active` | `completed` | `archived`), timestamps.
- **`savings_contributions`:** `id`, `goal_id`, `user_id` (`CASCADE`), `amount` (`DECIMAL(19,4) > 0`), `currency`, `contribution_date`, `note`, `created_at`. Composite FK `(user_id, goal_id)` (`CASCADE`).

---

## 6. Phase 3 Schema (Reading Library Implemented; Goals Planned)
Implemented via Alembic revision `f28e5fda7ef8` (`add_reading_library_tables`):
- **`books`:** `id`, `user_id` (`CASCADE`), `title`, `author`, `status` (`want_to_read` | `currently_reading` | `completed` | `paused`), `total_pages` (`>= 1` or `NULL`), `current_page` (`<= total_pages` when set), `rating` (`1..5` or `NULL`), `cover_image_url`, `personal_notes`, `started_at`, `completed_at`, timestamps. Constraints: `uq_books_user_id` `(user_id, id)`, `ck_books_total_pages_pos`, `ck_books_current_le_total`, `ck_books_rating_range`; index `idx_books_user_status`.
- **`book_quotes`:** `id`, `user_id` (`CASCADE`), `book_id`, `quote_text`, `page_number`, `note`, `created_at`. Composite FK `fk_book_quotes_user_book` `(user_id, book_id) -> books(user_id, id)` (`CASCADE`); index `idx_book_quotes_user_book`.
- **`reading_progress_logs`:** `id`, `user_id` (`CASCADE`), `book_id`, `log_date`, `previous_page`, `new_page`, `pages_read` (signed `INT`), `note`, `created_at`. Composite FK `fk_reading_logs_user_book` `(user_id, book_id) -> books(user_id, id)` (`CASCADE`); indexes `idx_reading_logs_user_date`, `idx_reading_logs_user_book_date`.

Planned for upcoming Phase 3 milestones:
- **Phase 3 (Goals & Vision Board — Milestone 3.2 Stage 1 Implemented via `8c3cabfabe86`):**
  - **`goals`:** `id`, `user_id` (`CASCADE`), `title`, `description`, `horizon` (`short_term` | `quarterly` | `yearly` | `life`), `category`, `priority` (`low` | `medium` | `high`), `status` (`active` | `completed`), `progress_mode` (`manual` | `milestones`), `manual_progress_pct` (`0..100`), `cover_image_url`, `start_date`, `target_date` (`>= start_date`), `completed_at`, `archived_at` (preserves prior `status` when archived/restored), timestamps. Constraints: `uq_goals_user_id` `(user_id, id)`, `ck_goals_manual_progress_pct`, `ck_goals_date_order`; index `idx_goals_user_status_archived`.
  - **`goal_milestones`:** `id`, `user_id` (`CASCADE`), `goal_id`, `title`, `due_date`, `is_completed`, `completed_at`, `sort_order`, timestamps. Composite FK `fk_milestone_user_goal` `(user_id, goal_id) -> goals(user_id, id)` (`CASCADE`); index `idx_milestones_user_goal`.
  - **`vision_board_items`:** `id`, `user_id` (`CASCADE`), `goal_id` (`FK -> goals.id ON DELETE SET NULL`), `title`, `affirmation`, `image_url`, `theme_group`, `position`, timestamps. Index `idx_vision_user_pos`.
  - **Cross-module links:** `tasks.goal_id` (`fk_tasks_goal_id -> goals.id ON DELETE SET NULL`) and `habits.goal_id` (`fk_habits_goal_id -> goals.id ON DELETE SET NULL`, index `idx_habits_user_goal`).

---

## 7. Milestone 3.4 Stage 1 Schema Additions (`696a1e9a23b6`)
- **`tasks.estimated_minutes`:** Nullable `INT UNSIGNED` (`ck_tasks_estimated_minutes_positive`: `estimated_minutes IS NULL OR estimated_minutes > 0`) for optional task time estimation.
- **`sleep_logs`:** `id`, `user_id` (`FK -> users.id ON DELETE CASCADE`), `sleep_date` (`DATE`), `bedtime_at` (`DATETIME(6)` UTC), `wake_at` (`DATETIME(6)` UTC), `duration_minutes` (`INT UNSIGNED`), `quality_rating` (`TINYINT UNSIGNED` nullable), `created_at`, `updated_at`. Constraints: `uq_sleep_logs_user_date` `(user_id, sleep_date)`, `ck_sleep_logs_duration_minutes` (`1..1440`), `ck_sleep_logs_quality_rating` (`NULL` or `1..5`), `ck_sleep_logs_wake_after_bedtime` (`wake_at > bedtime_at`); index `ix_sleep_logs_user_date`.
