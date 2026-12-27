# Softhour Planner — Local Setup Guide (Windows)

## Prerequisites

- **Node.js** 20+ and **npm**
- **Python** 3.11+
- **MySQL Server** 8.0+ running locally on port `3306`

---

## 1. Database Setup (MySQL)

Create the database and ensure your local MySQL user has privileges on it:

```sql
CREATE DATABASE IF NOT EXISTS softhour_planner
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

---

## 2. Backend Setup (`backend/`)

Open PowerShell in `backend/`:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend\.env` and set `DATABASE_URL` with your local MySQL credentials and a strong `JWT_SECRET_KEY`:

```env
DATABASE_URL=mysql+pymysql://<username>:<password>@127.0.0.1:3306/softhour_planner?charset=utf8mb4
JWT_SECRET_KEY=<generate-with-python-secrets-token_urlsafe-48>
COOKIE_SECURE=false
COOKIE_SAMESITE=lax
CORS_ORIGINS=["http://localhost:5173","http://127.0.0.1:5173"]
```

Generate a random secret in PowerShell:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

> **Note:** In production, set `ENVIRONMENT=production`, `COOKIE_SECURE=true` (HTTPS), and a strong `JWT_SECRET_KEY` (32+ characters). Never use `*` in `CORS_ORIGINS`.

Run Alembic migrations:

```powershell
.\.venv\Scripts\alembic.exe upgrade head
```

Start the FastAPI development server:

```powershell
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify health endpoint:
- Open `http://127.0.0.1:8000/api/v1/health` or `http://127.0.0.1:8000/docs`.

---

## 3. Frontend Setup (`frontend/`)

Open a second PowerShell terminal in `frontend/`:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:5173` in your browser.

### Production Build Check

```powershell
cd frontend
npm run build
```

---

## 4. Creating and Testing an Account

1. Start both the backend (`uvicorn`) and frontend (`npm run dev`).
2. Open `http://localhost:5173` — unauthenticated visitors are redirected to `/login`.
3. Click **Create an account** (`/register`), enter a full name, email, and password (minimum 8 characters with letters and numbers), and submit.
4. You will be signed in and redirected to `/` (Home Dashboard).
5. Refreshing the page restores your session automatically via `POST /api/v1/auth/refresh` using the `HttpOnly` refresh cookie and `X-CSRF-Token` double-submit header.
6. Click **Sign out** in the sidebar or mobile header to revoke the session and clear cookies.

### Running Backend Automated Tests

Backend tests use an isolated `<database>_test` database on your local MySQL server (never modifying `softhour_planner`):

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```
