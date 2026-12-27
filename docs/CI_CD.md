# Softhour Planner — CI/CD & Release Pipeline

> [!IMPORTANT]
> `.github/workflows/deploy.yml` is a **gated deployment template** until a GitHub remote repository, `production` environment protection rules, secrets, and a target Linux VPS are configured.

---

## 1. Workflow Overview

- **`.github/workflows/ci.yml`:** Runs on pushes to `main`, pull requests targeting `main`, and `workflow_dispatch`. Validates backend migrations & tests against MySQL 8.0, frontend unit tests & Vite PWA build, and Docker image builds + Compose config.
- **`.github/workflows/deploy.yml`:** Manual `workflow_dispatch`-only deployment template gated by the protected GitHub `production` environment.

---

## 2. CI Triggers & Concurrency

- `ci.yml`: `push` (`main`), `pull_request` (`main`), `workflow_dispatch` with `concurrency` canceling superseded runs per ref.
- `deploy.yml`: `workflow_dispatch` only (never auto-deploys on branch pushes), `cancel-in-progress: false`.

---

## 3. MySQL 8.0 Service Lifecycle (`ci.yml`)

- Ephemeral `mysql:8.0` service container with healthcheck (`mysqladmin ping`).
- Uses disposable CI-only credentials (`ci_user`, `ci_user_password_only`), never production secrets.

---

## 4. Backend Test & Migration Steps

1. Install pinned `backend/requirements.txt` (with `pip` cache).
2. Run `alembic upgrade head`, `alembic current`, and `alembic check` against the fresh CI MySQL database.
3. Run `pytest -v`.

---

## 5. Frontend Test & Build Steps

1. Run `npm ci` (with `npm` cache).
2. Run `npm test`.
3. Run `npm run build` (`VITE_API_BASE_URL=/api/v1`).
4. Verify `dist/sw.js`, `dist/manifest.webmanifest`, `dist/workbox-*.js`, and absence of secret identifiers.

---

## 6. Docker Image Build Validation

- `docker-build` runs after `backend` and `frontend` pass.
- Builds both images with Buildx (`push: false`), verifies backend runs as non-root (`id -u != 0`), verifies no `.env` files exist in the images, and runs `docker compose -f docker-compose.yml config -q`.

---

## 7. Workflow Permissions & Security

- Least-privilege `permissions: contents: read` on both workflows.
- No `pull_request_target` on PR code execution.
- User inputs (`inputs.image_tag`) passed via `env:` rather than direct shell interpolation.
- Third-party actions use official major tags (`actions/checkout@v4`, `actions/setup-python@v5`, `actions/setup-node@v4`, `docker/setup-buildx-action@v3`, `docker/build-push-action@v6`); pin to full commit SHAs if required by organization policy.

---

## 8. Secret Handling & 9. Protected Environment

Required secrets in the GitHub `production` environment (with **Required reviewers** enabled):
- `PROD_SSH_HOST`, `PROD_SSH_USER`, `PROD_SSH_KEY`, `PROD_DEPLOY_PATH` (and container registry credentials if using a remote registry).

---

## 10. Release / Tag Strategy & 11. Deployment Process

- Tag releases as semantic versions (`v1.0.0`, `v1.0.1`, `v1.1.0`) or immutable commit SHAs (`latest` is rejected by `deploy.yml`).
- Deployment order: verify tag → backup DB (`./scripts/backup_mysql.sh`) → pull/build approved tag → `docker compose run --rm backend alembic upgrade head` → `docker compose up -d` → verify `/api/v1/health`.

---

## 12. Database Migration Safety & 13. Application Rollback

- **Never** run `alembic downgrade` automatically on deployment failure—application rollback and database rollback are separate operations.
- Author schema changes as backward-compatible expand-and-contract migrations and take a verified backup before risky migrations.
- **Application Rollback:** If healthchecks fail and the previous app version is schema-compatible, re-deploy `previous_image_tag`. If schema compatibility is uncertain, halt and intervene manually.

---

## 14. Troubleshooting, 15. Known Limitations & 16. Pre-Enablement Steps

- **Verified CI Status:** `.github/workflows/ci.yml` has been verified live on GitHub Actions (`Backend Tests & Migrations`, `Frontend Tests & Vite PWA Build`, and `Docker Image & Compose Validation` all passing).
- **Local Limitations:** `actionlint` and `docker` are not installed on the local Windows dev host, so multi-container Compose runtime startup remains deferred until Docker Engine is available.
- **Before enabling `deploy.yml`:** Configure `production` environment reviewers/secrets, provision Linux VPS + domain with `.env.production`, verify `TRUSTED_PROXY_IPS`, and replace placeholder SSH/registry steps.
