# Softhour Planner — Product Requirements Document (PRD)

**Tagline:** *"Your life, one calm dashboard."*  
**Version:** 1.0 (Foundation)  
**Date:** December 2026  
**Status:** Proposed for Review

---

## 1. Executive Summary & Product Vision

**Softhour Planner** is a peaceful, nature-inspired personal productivity and life-management web application. It brings everyday life organization—habits, tasks, scheduling, budgeting, reading, goals, and wellness—into a single cohesive, calming workspace.

Unlike high-pressure, sterile, or hyper-gamified productivity tools that punish missed days with broken streaks or overwhelming admin-style tables, Softhour Planner embraces a **Cozy Nature** philosophy:
- **Calm clarity over clutter:** Generous whitespace, soft organic surfaces, gentle motion, and thoughtful information hierarchy.
- **Compassion over guilt:** Progress is cumulative and resilient. Missing a day never destroys what the user has grown.
- **Unified life context:** Daily tasks, habits, calendar blocks, and wellness check-ins live side by side and feed into a living **Growth Garden**.

---

## 2. Target Audience & Personas

| Persona | Profile | Primary Needs |
| :--- | :--- | :--- |
| **The Mindful Planner** | Young professional or student juggling work, personal goals, and self-care. | A single calm place to see today's priorities, track daily habits, and avoid burnout. |
| **The Gentle Habit Builder** | Someone who repeatedly abandons streak-based apps after missing one or two days. | Non-punitive habit tracking with visual, rewarding feedback that celebrates consistency without shame. |
| **The Holistic Organizer** | Individual tracking multiple life areas (reading, finances, water/wellness, long-term goals) across disconnected apps. | One unified platform with consistent aesthetics, themes, and cross-module visibility. |

---

## 3. Core Product Principles

1. **Non-Punitive Gamification:** Existing tree growth, unlocked items, and earned points are never decremented or reset when a user misses a day.
2. **Validated Activity Rewards:** Growth points are awarded only for genuine, server-validated user actions (completing a habit log, finishing a task, completing a book, or completing a goal) with idempotency and anti-abuse safeguards (no infinite toggle-farming). Calendar events and Wellness entries (water, mood, breathing, sleep) award `0 GP`.
3. **Strict User Data Isolation:** Every user's personal data (tasks, habits, finances, journal/wellness notes, garden state) is strictly scoped to their authenticated account at both API and database query levels.
4. **Accessible & Responsive First:** Full keyboard navigation, WCAG AA contrast in both Light (Warm Cream/Sage) and Dark (Deep Plum/Lavender) themes, and seamless layouts from mobile (`360px+`) to desktop (`1440px+`).
5. **Phased Quality:** Release 1 delivers a rock-solid core (Auth, Preferences, Light/Dark Themes, Dashboard, Habits, Tasks, Basic Calendar, Initial Growth Garden) while architecturally preparing all 10 modules for clean iterative expansion.

---

## 4. Application Modules & Functional Requirements

### 4.1 Home Dashboard (Phase 1)
- **Purpose:** The calm daily command center answering *"What matters today, and how am I doing?"*
- **Requirements:**
  - Personalized greeting with current date and gentle summary (e.g., *"3 tasks due today · 2/5 habits tended"*).
  - **Today's Focus / Quick Tasks:** Top priority or due-today tasks with inline completion toggle and quick-add input.
  - **Daily Habits Snapshot:** Today's active habits with one-tap check-in and immediate Growth Point feedback.
  - **Mini Calendar / Today's Schedule:** Upcoming events for today and quick navigation to the full Calendar.
  - **Growth Garden Widget:** Live preview of the user's Growth Tree stage, current Growth Points, and quick link to visit/interact with the full Garden.
  - **Modular Preview Cards (Phase 2+ placeholders/summaries):** Clean, non-intrusive teaser or summary slots once later modules are enabled (Budget snapshot, Wellness water intake, Reading progress).

### 4.2 Habit Garden (Phase 1)
- **Purpose:** Build sustainable daily/weekly routines represented as living plants.
- **Requirements:**
  - Create, edit, archive, and delete habits.
  - Habit attributes: Title, description/intention, frequency (`daily`, `weekdays`, `weekends`, `custom_days`), target count per day (default `1`), category/icon, color accent.
  - Daily check-in / log toggle for the selected date (default today, with ability to view recent days).
  - Non-punitive metrics: Total completions, current gentle rhythm (active days in last 7/30 days), and lifetime completions—never resetting total progress to zero on a missed day.
  - Completing a habit awards validated Growth Points (once per habit per scheduled day).

### 4.3 Tasks (Phase 1)
- **Purpose:** Clear, stress-free task and to-do management.
- **Requirements:**
  - Create, edit, complete, and delete tasks.
  - Task attributes: Title, notes/description, status (`todo`, `in_progress`, `done`), priority (`low`, `medium`, `high`), due date (optional), due time (optional), category/tag, estimated duration (optional).
  - Views & Filters: *Today*, *Upcoming*, *All*, *Completed*, plus filter by priority/category and search by title.
  - Subtasks / checklist items (Phase 1.5 or Phase 2 if scoped out of MVP—MVP supports flat tasks with rich notes, Phase 2 adds subtasks/recurring tasks).
  - Completing a task for the first time awards validated Growth Points.

### 4.4 Calendar (Phase 1 — Basic; Phase 2 — Enhanced)
- **Purpose:** Time-blocking and schedule awareness in a calm visual layout.
- **Requirements (Phase 1):**
  - Month view and Week/Day agenda view.
  - Create, edit, and delete calendar events (title, description, start datetime, end datetime, all-day flag, color tag, category).
  - Overlay due tasks on their due dates so users see deadlines alongside events.
- **Requirements (Phase 2+):**
  - Drag-and-drop rescheduling, recurring events, and habit/wellness time-block suggestions.

### 4.5 Growth Garden — Signature Feature (Phase 1 Initial; Phase 2+ Expanded)
- **Purpose:** The emotional heart and central gamification system of Softhour Planner.
- **Requirements (Phase 1):**
  - **Growth Points (GP) Ledger:** Immutable activity log recording points earned from validated completions (e.g., `+10 GP` task completed, `+15 GP` habit tended, `+5 GP` event/check-in). Duplicate toggling of the same task/habit on the same day does *not* grant duplicate points.
  - **Tree Growth Stages:** Progressive stages based on cumulative lifetime GP (e.g., *Seedling → Sprout → Young Sapling → Blooming Tree → Ancient Canopy*). Progress never regresses.
  - **Interactive Tree Canvas:** Custom SVG/illustrated tree with Framer Motion animations. Users can **click/tap or "Shake Tree"** to trigger playful visual effects (falling leaves, floating petals, gentle sway, encouraging nature messages).
  - **Initial Unlocks & Achievements:** Starter seeds/flowers/decorations unlocked at GP milestones, plus foundational achievement badges (e.g., *First Seed Planted*, *First 10 Tasks*, *7-Day Gentle Rhythm*).
- **Requirements (Phase 2+):**
  - Garden customization (placing unlocked flowers, mushrooms, lanterns, benches, birds around the tree), seasonal themes, and expanded achievement catalog.

### 4.6 Budget Planner (Phase 2 — Architecturally Supported in Phase 1)
- **Purpose:** Mindful personal finance tracking without spreadsheet anxiety.
- **Requirements:**
  - Income and expense transaction logging (amount, currency, category, date, note, payment method).
  - Monthly category budgets with soft progress bars (Recharts visualizations: spending by category, monthly trend).
  - Savings goals linked optionally to Goals & Vision Board.

### 4.7 Reading Library (Phase 3 — Architecturally Supported in Phase 1)
- **Purpose:** Track books, reading progress, and reflections.
- **Requirements:**
  - Bookshelf statuses: *Want to Read*, *Currently Reading*, *Completed*, *Paused*.
  - Progress tracking (current page / total pages or percentage), rating, favorite quotes, and personal notes.
  - Completing a book awards milestone Growth Points.

### 4.8 Goals & Vision Board (Phase 3 — Architecturally Supported in Phase 1)
- **Purpose:** Long-term direction and visual inspiration.
- **Requirements:**
  - Life goals with horizon (`short_term`, `quarterly`, `yearly`, `life`), category, target date, and milestone check-ins.
  - Vision board cards with image URLs/uploads, affirmations, and thematic grouping.
  - Ability to link Tasks or Habits to a parent Goal.

### 4.9 Wellness Corner (Phase 2 — Implemented; Sleep Tracking Added in Milestone 3.4)
- **Purpose:** Gentle daily check-ins for body and mind (all Wellness actions award `0 GP`).
- **Requirements:**
  - Daily water intake tracker (glasses/ml toward customizable daily goal).
  - Mood & energy check-in (calm nature-themed mood states + optional short reflection note).
  - Guided breathing sessions (`breathing_sessions`), separate from sleep tracking.
  - Private Sleep Tracking (`sleep_logs`) with overnight bedtime/wake-up logging, server-computed duration, optional quality rating, and a gentle 7-day sleep duration chart (excluded from the general Home Dashboard summary).

### 4.10 User Settings & Preferences (Phase 1)
- **Purpose:** Personalize the Softhour experience and manage account security.
- **Requirements:**
  - Profile management (display name, email, avatar/botanical icon, timezone).
  - **Theme switcher:** Light Theme (*Cozy Meadow* — warm cream/sage) and Dark Theme (*Twilight Plum* — deep plum/lavender), persisted in DB and synced to `localStorage` for zero-flash load.
  - Preferences: Start of week (Monday/Sunday), time format (`12h`/`24h`), daily water goal (for Wellness), sound/animation reduction (`prefers-reduced-motion` override).
  - Password change and account session management.

---

## 5. Non-Functional Requirements

- **Security:**
  - Passwords hashed with `bcrypt` / `argon2` via `passlib` or `pwdlib`.
  - Short-lived JWT access tokens + secure refresh token flow (or configurable HTTP-only cookie / bearer strategy with strict validation).
  - Input validation via Pydantic v2 on all endpoints; parameterized SQLAlchemy queries to prevent SQL injection.
  - CORS restricted to configured frontend origins; zero hardcoded secrets (`.env` driven).
- **Performance:**
  - Dashboard initial API payload < 300ms locally.
  - Frontend code-splitting by route (`React.lazy`) so Phase 2+ modules do not bloat Phase 1 bundle.
- **Accessibility:**
  - Semantic HTML (`<main>`, `<nav>`, `<aside>`, `<button>`), ARIA labels on icon buttons and interactive garden elements, focus-visible rings, and `prefers-reduced-motion` support on Framer Motion animations.
- **Reliability & Data Integrity:**
  - MySQL InnoDB with foreign key constraints, `ON DELETE CASCADE` for user-owned child records, and unique constraints (e.g., `(habit_id, log_date)` for daily habit logs; `(user_id, source_type, source_id, event_key)` for idempotent Growth Point awards).

---

## 6. Success Metrics (MVP / Phase 1)

- User can register, log in, switch between Light and Dark themes, and have preferences persist across reloads.
- User can create and complete habits, tasks, and calendar events, with changes reflected immediately on the Home Dashboard.
- Completing a valid activity reliably increments Growth Points once, advances the Growth Tree when thresholds are crossed, and never deducts points on missed days.
- All endpoints enforce user isolation (verified via automated integration tests).
