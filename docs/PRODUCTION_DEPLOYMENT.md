# Softhour Planner — Production Deployment Guide

> [!IMPORTANT]
> Production deployment is **not yet approved** until Milestone 4.4 Stages 2–4 (authentication rate limiting, backup/restore automation, CI/CD validation, and live container smoke testing) are complete.

---

## 1. Architecture Overview

Softhour Planner runs as a four-service Docker Compose stack on an internal bridge network (`softhour_internal`):

- **`proxy` (`caddy:2.8-alpine`):** Only publicly exposed service (`80:80`, `443:443`). Handles automatic Let's Encrypt HTTPS, security headers, `/api/*` routing to `backend:8000`, and all other routes to `frontend:8080`.
- **`frontend` (`nginx:1.27-alpine`):** Serves the compiled Vite production bundle (`dist/`), enforces PWA cache rules (`no-cache` for `index.html`, `sw.js`, `workbox-*.js`, `manifest.webmanifest`; `immutable` for hashed `/assets/*`), and handles React Router SPA fallback.
- **`backend` (`python:3.13-slim` + Uvicorn):** Runs FastAPI on internal port `8000` as non-root `appuser` with `--proxy-headers` restricted to `TRUSTED_PROXY_IPS`.
- **`db` (`mysql:8.0`):** Internal-only MySQL 8.0 database persisted on named volume `softhour_mysql_data`.

---

## 2. Server Prerequisites

- Linux host with Docker Engine & Docker Compose v2 plugin installed.
- Provisional minimum VPS sizing (not a confirmed load-tested SLA): `1–2 vCPU`, `2 GB RAM`, `20+ GB SSD`.
- Firewall allowing inbound TCP `80` and `443` only (keep `3306` and `8000` closed).

---

## 3. Domain & DNS Preparation

Point your domain's `A` (and optional `AAAA`) DNS record to `<SERVER_IP>` before starting Caddy so ACME HTTP-01/TLS-ALPN-01 certificate issuance succeeds.

---

## 4. Production Environment Setup

```bash
cp .env.production.example .env.production
chmod 600 .env.production
```

Edit `.env.production` and replace all `REPLACE_WITH_*` placeholders, `DOMAIN`, `ACME_EMAIL`, and `CORS_ORIGINS` (`https://<YOUR_DOMAIN>`). Never commit `.env.production`.

---

## 5. Secret Generation Guidance

Generate cryptographically random secrets on the server:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Use distinct generated values for `JWT_SECRET_KEY`, `MYSQL_PASSWORD`, and `MYSQL_ROOT_PASSWORD`.

---

## 6. Docker Compose Service Topology

- `proxy` → public `80`, `443`
- `frontend` → internal `8080`
- `backend` → internal `8000`
- `db` → internal `3306`

---

## 7. Initial Database Startup

Start only `db` first and wait until it reports `healthy`:

```bash
docker compose up -d db
docker compose ps db
```

---

## 8. Controlled Alembic Migration

Migrations **never** run automatically during FastAPI startup. Run them as a controlled one-shot command before starting `backend`:

```bash
docker compose run --rm backend alembic upgrade head
docker compose run --rm backend alembic current
```

---

## 9. Application Startup

```bash
docker compose up -d --build
```

---

## 10. Healthcheck Verification

```bash
docker compose ps
curl -fsS https://<YOUR_DOMAIN>/api/v1/health
```

Expected response: `{"status":"ok","database":"connected","environment":"production"}`.

---

## 11. HTTPS Verification

Confirm HTTP redirects to HTTPS, TLS certificate is valid, and response headers include `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY`.

---

## 12. Updating Images & Deploying New Versions

See [CI_CD.md](./CI_CD.md) for the automated CI validation and gated `.github/workflows/deploy.yml` release template. Manual deployment steps:

1. Pull updated source / images (`<REGISTRY>/<IMAGE>:<TAG>`).
2. Rebuild images (`docker compose build`).
3. Run controlled migrations (`docker compose run --rm backend alembic upgrade head`).
4. Recreate services (`docker compose up -d`).
5. Verify `/api/v1/health` and PWA `sw.js` `Cache-Control: no-cache, must-revalidate`.

---

## 13. Database Persistence

MySQL data is stored in the named Docker volume `softhour_mysql_data`.

---

## 14. Safe Shutdown

```bash
docker compose down
```

`docker compose down` stops and removes containers while **preserving** `softhour_mysql_data` and Caddy certificate volumes.

> [!CAUTION]
> **NEVER** run `docker compose down -v` in normal operations or deployments. The `-v` flag deletes declared named volumes, including `softhour_mysql_data`, and **destroys all database data**.

---

## 15. Backup & Restore Responsibilities

Automated MySQL backups (`scripts/backup_mysql.sh`), encryption (`age`/`gpg`), off-host checksum verification, retention pruning (`7` daily / `4` weekly / `3` monthly), safe restore (`scripts/restore_mysql.sh`), rate limiting, and structured JSON logging are documented in [BACKUP_AND_RECOVERY.md](./BACKUP_AND_RECOVERY.md). CI/CD automation (Stage 3) and live container smoke verification (Stage 4) remain pending before production launch.

---

## 16. Troubleshooting

- **Backend fails on startup:** Verify `ENVIRONMENT=production`, `DEBUG=false`, `COOKIE_SECURE=true`, `JWT_SECRET_KEY >= 32` chars, HTTPS `CORS_ORIGINS`, and non-placeholder `DATABASE_URL`.
- **403 CSRF / Origin errors:** Confirm `CORS_ORIGINS` matches the exact `https://<YOUR_DOMAIN>` origin and `COOKIE_SECURE=true` is used over HTTPS.
- **Database connection refused:** Check `docker compose ps db` and ensure `DATABASE_URL` uses hostname `db`.

---

## 17. Security Checklist

- [ ] `.env.production` has `chmod 600` and is excluded from Git.
- [ ] `DEBUG=false` and `COOKIE_SECURE=true`.
- [ ] Unique `JWT_SECRET_KEY`, `MYSQL_PASSWORD`, and `MYSQL_ROOT_PASSWORD`.
- [ ] Ports `3306` and `8000` are not exposed publicly.
- [ ] Rate limiting and off-host backups enabled (M4.4 Stage 2).
