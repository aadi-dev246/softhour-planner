# Softhour Planner — Production Deployment Guide

> [!NOTE]
> **Milestone 5 Stage 3 Status:** Application code, GitHub Actions CI, and production Docker/Compose configurations are ready. **Production deployment has not occurred** (no domain or VPS provisioned; zero-cost readiness stage). Live multi-container Docker runtime verification remains pending until Docker Engine is available.

---

## 1. Architecture Overview

Softhour Planner runs as a four-service Docker Compose stack on an internal bridge network (`softhour_internal`):

- **`proxy` (`caddy:2.8-alpine`):** Only publicly exposed service (`80:80`, `443:443`). Handles automatic Let's Encrypt HTTPS, security headers, `/api/*` routing to `backend:8000`, and all other routes to `frontend:8080`.
- **`frontend` (`nginx:1.27-alpine`):** Serves the compiled Vite production bundle (`dist/`), enforces PWA cache rules (`no-cache` for `index.html`, `sw.js`, `workbox-*.js`, `manifest.webmanifest`; `immutable` for hashed `/assets/*`), and handles React Router SPA fallback.
- **`backend` (`python:3.13-slim` + Uvicorn):** Runs FastAPI on internal port `8000` as non-root `appuser` with `--proxy-headers` restricted to `TRUSTED_PROXY_IPS` (defaults safely to `127.0.0.1` until the deployed `proxy` IP is verified).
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

### Trusted Proxy Verification (Post-Deployment)

`.env.production.example` defaults `TRUSTED_PROXY_IPS=127.0.0.1` so unrelated private networks (`172.16.0.0/12`, `10.0.0.0/8`) are never trusted blindly. After starting `docker compose up -d`, inspect the exact `proxy` container IP or `softhour_internal` subnet and update `TRUSTED_PROXY_IPS` in `.env.production`:

```bash
docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' softhour-planner-proxy-1
```

Then set `TRUSTED_PROXY_IPS=127.0.0.1,<EXACT_PROXY_IP>/32` and recreate `backend` (`docker compose up -d backend`).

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
- [ ] `TRUSTED_PROXY_IPS` verified against the live `proxy` container IP (not broad `172.16.0.0/12` or `10.0.0.0/8`).
- [ ] Ports `3306` and `8000` are not exposed publicly.
- [ ] Rate limiting and off-host backups enabled.

---

## 18. Zero-Cost Hosting Research & Limitations (Stage 3C)

For Softhour Planner's architecture (**React SPA/PWA + Python 3.13 FastAPI + MySQL 8.0 + HttpOnly cross-site/same-origin cookies**), genuinely free options fall into distinct categories with important tradeoffs:

| Category | Examples | What Works | Key Limitations for Softhour Planner |
| --- | --- | --- | --- |
| **Free Static / SPA Hosting** | GitHub Pages, Cloudflare Pages, Netlify Free, Vercel Hobby | Free HTTPS, global CDN, custom domains | Frontend-only (`dist/`); cannot host FastAPI or MySQL 8.0. Separate origin from API requires `COOKIE_SAMESITE=none` + HTTPS CORS adjustments. |
| **Free Backend PaaS** | Render Free Web Service, Koyeb Free, Railway Free Trial (time/credit-limited) | Can run Docker/Python FastAPI over HTTPS | Cold-start sleep after inactivity (15 min on Render), ephemeral local filesystem, **no bundled persistent MySQL 8.0**, and trial credits expire. |
| **Free Managed MySQL** | Aiven Free MySQL, TiDB Serverless (MySQL-compatible), PlanetScale (no free tier) | Hosted SQL without VPS management | Strict storage/connection caps, potential sleep/pause policies, or MySQL 8.0 InnoDB compatibility differences (`TiDB`). |
| **Temporary Tunnels (Dev/Demo Only)** | Cloudflare Tunnel (`cloudflared`), ngrok Free | Zero-cost HTTPS preview from local machine | Requires local PC + MySQL running; unstable/ephemeral URLs on free tier; not suitable for 24/7 production. |
| **Cloud Free Tiers / Trials** | Oracle Cloud Always Free ARM/AMD, AWS/GCP/Azure 12-month or credit trials | Full Linux VM capable of running the entire Docker Compose stack | Requires payment card for identity verification (risk of accidental overage if trial expires or limits are exceeded). |

**Recommendation:** Keep development and CI on **GitHub Actions (free for public repos) + local Windows/Docker** at zero cost until ready to provision a dedicated low-cost Linux VPS + domain.

---

## 19. Future Production Infrastructure Requirements (Stage 3D)

When ready to deploy publicly, complete these requirements in order:

1. **Domain & DNS:** Register a domain; create `A` (and optional `AAAA`) records pointing `@` (or subdomain `planner`) to the VPS public IPv4/IPv6 with low TTL (`300s`) during initial cutover.
2. **VPS:** Provision a Linux VPS (`Ubuntu 24.04 LTS` / `Debian 12`, `1–2 vCPU`, `2+ GB RAM`, `20+ GB SSD`), disable password SSH login (SSH keys only), and install Docker Engine + Docker Compose v2.
3. **Firewall:** Allow inbound TCP `22` (SSH, restricted if possible), `80` (ACME HTTP-01 + HTTPS redirect), and `443` (HTTPS); block `3306` and `8000` externally.
4. **HTTPS:** Configure `DOMAIN`, `ACME_EMAIL`, and `CORS_ORIGINS=["https://<YOUR_DOMAIN>"]` in `.env.production` so Caddy provisions and renews Let's Encrypt TLS automatically.
5. **Database & Migrations:** Start `db` first, verify `healthy`, and run `docker compose run --rm backend alembic upgrade head` before starting `backend`.
6. **Trusted Proxy & Secrets:** Generate unique `JWT_SECRET_KEY`, `MYSQL_PASSWORD`, and `MYSQL_ROOT_PASSWORD`, then verify and pin `TRUSTED_PROXY_IPS` to the deployed `proxy` IP.
7. **Backups:** Configure `scripts/backup_mysql.sh` with `age`/`gpg` encryption, off-host storage (`BACKUP_REMOTE_DEST`), cron schedule, and periodic `scripts/restore_mysql.sh` drills into `softhour_restore_test`.
8. **Monitoring:** Configure `BACKUP_ALERT_HOOK` for backup failures, monitor `/api/v1/health` uptime (`200 OK` + `"database":"connected"`), and track disk space on the VPS volume.
