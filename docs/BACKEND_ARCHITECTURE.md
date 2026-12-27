# Softhour Planner — Backend Architecture

**Stack:** Python 3.11+, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, PyMySQL (or `mysqlclient`), JWT (`PyJWT` / `python-jose`), `passlib[bcrypt]` (or `pwdlib`).

---

## 1. Architectural Pattern: Layered Modular Monolith

A clean layered architecture keeps HTTP routing, validation, business logic, and database persistence strictly decoupled:

1. **API / Router Layer (`app/api/v1/`):** Parses requests via Pydantic schemas, injects the authenticated `current_user` and DB session, delegates to services, and returns serialized responses.
2. **Service Layer (`app/services/`):** Contains all domain rules, user-ownership checks, and cross-module orchestration (e.g., `TaskService.complete_task()` calling `GardenService.award_points()`).
3. **Data / Model Layer (`app/models/`):** SQLAlchemy 2.0 declarative models with explicit relationships, indexes, and constraints.
4. **Core Infrastructure (`app/core/`):** Configuration (`pydantic-settings`), security (JWT creation/verification, password hashing), database session factory, and unified exception handlers.

---

## 2. Directory Structure

```text
backend/
├── alembic/
│   ├── versions/                 # Database migration scripts
│   └── env.py
├── app/
│   ├── api/
│   │   ├── deps.py               # get_db, get_current_user dependencies
│   │   └── v1/
│   │       ├── router.py         # Aggregates all v1 routers
│   │       ├── auth.py
│   │       ├── users.py
│   │       ├── dashboard.py
│   │       ├── habits.py
│   │       ├── tasks.py
│   │       ├── calendar.py
│   │       ├── garden.py
│   │       └── ...               # Phase 2/3 routers (budget, wellness, reading, goals)
│   ├── core/
│   │   ├── config.py             # Settings loaded from .env
│   │   ├── security.py           # Password hashing & JWT encode/decode
│   │   └── exceptions.py         # Custom domain exceptions & JSON error handlers
│   ├── db/
│   │   ├── base.py               # DeclarativeBase & model imports for Alembic
│   │   └── session.py            # SQLAlchemy engine & SessionLocal
│   ├── models/                   # SQLAlchemy ORM models
│   │   ├── user.py
│   │   ├── habit.py
│   │   ├── task.py
│   │   ├── calendar_event.py
│   │   ├── garden.py
│   │   └── ...                   # Future module models
│   ├── schemas/                  # Pydantic v2 request/response schemas
│   ├── services/                 # Business logic & Growth Garden reward engine
│   │   ├── auth_service.py
│   │   ├── habit_service.py
│   │   ├── task_service.py
│   │   ├── calendar_service.py
│   │   ├── garden_service.py     # Validated GP awards, stage calculation, unlocks
│   │   └── dashboard_service.py
│   └── main.py                   # FastAPI app factory, CORS, lifespan, healthcheck
├── tests/                        # Pytest suite (unit + API integration tests)
├── .env.example
├── alembic.ini
└── requirements.txt
```

---

## 3. Authentication & Security Design

- **Password Hashing:** `bcrypt` with per-user salt. Passwords are never logged or returned in any schema.
- **JWT Strategy:**
  - `POST /api/v1/auth/login` and `/register` issue a signed JWT **Access Token** (e.g., 30–60 min expiry) and a **Refresh Token** (7–14 days, stored in an `HttpOnly`, `SameSite=Lax` cookie or returned for secure client refresh depending on deployment topology; `HttpOnly` cookie for refresh + Bearer access token in memory is recommended).
  - Every protected endpoint uses `Depends(get_current_user)` which validates the JWT signature, expiration, and fetches the active user.
- **Strict User Data Isolation:**
  - Every service query filters by `Model.user_id == current_user.id`.
  - Accessing or modifying a resource owned by another user returns `404 Not Found` (or `403 Forbidden`) consistently without leaking existence.
- **Configuration & Secrets:**
  - Loaded via `pydantic-settings` from `.env` (`DATABASE_URL`, `JWT_SECRET_KEY`, `CORS_ORIGINS`, `ENVIRONMENT`). Application fails fast on startup if `JWT_SECRET_KEY` is missing or insecure in production.

---

## 4. Signature Feature: Validated Growth Garden Engine (`GardenService`)

To uphold *"The reward system must be based on genuine, validated user activity"* and *"Never destroy existing progress when a user misses a day"*:

1. **Server-Side Only Point Awards:** Clients never send a `points` amount to an endpoint. Only domain actions (`complete_task`, `log_habit`, `create_calendar_event` / `complete_wellness_checkin`) trigger `GardenService.award_points(...)`.
2. **Idempotency Key (`event_key`):**
   - Each award generates a deterministic `event_key` stored with a `UNIQUE(user_id, event_key)` constraint in `garden_point_events`:
     - Task completion: `task_complete:{task_id}` (awarded **once** per task lifetime—toggling a task undone and done again does not farm points).
     - Habit completion: `habit_log:{habit_id}:{YYYY-MM-DD}` (awarded **once** per habit per date).
     - Calendar event: `calendar_create:{event_id}` (capped reasonably per day or awarded once per event).
3. **Monotonic Progression:**
   - `garden_profiles.total_points` only increases (or remains unchanged).
   - `tree_stage` (`1` to `5`) is derived deterministically from `total_points` thresholds (`0`, `100`, `300`, `700`, `1500`).
   - Achievement evaluation runs inside the same DB transaction after awarding points.

---

## 5. Error Handling & Observability

- Unified JSON error envelope across all endpoints:
  ```json
  {
    "error": {
      "code": "RESOURCE_NOT_FOUND",
      "message": "Task not found.",
      "details": null
    }
  }
  ```
- Structured request logging (method, path, status, duration_ms, user_id if authenticated) with zero PII/passwords in logs.
- `GET /api/v1/health` checks app and MySQL connectivity (`SELECT 1`).
