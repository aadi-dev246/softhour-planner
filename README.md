# Softhour Planner

*"Your life, one calm dashboard."*

Softhour Planner is a peaceful, nature-inspired personal productivity and life-management web application featuring **Cozy Meadow** (Light) and **Twilight Plum** (Dark) themes, strict user data isolation, and an interactive Growth Garden.

## Tech Stack

- **Frontend:** React 18, Vite, JavaScript, Tailwind CSS, React Router, Framer Motion, Recharts, Lucide React
- **Backend:** Python 3.13+, FastAPI, SQLAlchemy 2.0, Pydantic v2, Alembic, PyMySQL
- **Database:** MySQL 8.0+ (InnoDB, `utf8mb4_unicode_ci`)

## Project Structure

```text
softhour-planner/
├── backend/                # FastAPI + SQLAlchemy 2.0 + Alembic
│   ├── alembic/            # Database migrations
│   ├── app/
│   │   ├── api/v1/         # Versioned API endpoints (/api/v1)
│   │   ├── core/           # Settings & unified exception handling
│   │   ├── db/             # Engine, session, DeclarativeBase
│   │   ├── models/         # SQLAlchemy ORM models
│   │   ├── schemas/        # Pydantic v2 schemas
│   │   └── services/       # Business logic layer
│   └── tests/              # Pytest suite
├── frontend/               # React + Vite + Tailwind CSS
│   └── src/
│       ├── app/            # App root, router, module registry
│       ├── components/     # Reusable UI primitives & layout shell
│       ├── context/        # ThemeContext (zero-flash persistence)
│       ├── features/       # Feature-based modules
│       ├── lib/            # API client, date & motion utilities
│       └── styles/         # Design tokens & global CSS
└── docs/                   # Foundation documentation & guides
```

## Quick Start (Windows)

See [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) for full step-by-step setup, MySQL configuration, and run commands.
