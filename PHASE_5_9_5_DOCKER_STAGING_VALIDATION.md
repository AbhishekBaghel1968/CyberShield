# CyberShield — Phase 5.9.5: Docker Staging Validation Report

**Date:** 2026-11-30  
**Host Environment:** Windows Workstation (`D:\CyberShield`)  
**Docker Engine / Compose Availability:** **Unavailable** (`docker` CLI not installed)

---

## 1. Environment Check Executed

| Command Executed | Exit Code | Output Observed |
| :--- | :---: | :--- |
| `docker --version; docker compose version` | `1` | `docker : The term 'docker' is not recognized as the name of a cmdlet, function, script file, or operable program.` |

In accordance with strict safety rules:
- Docker was **NOT** installed automatically.
- No successful container build or runtime verification is claimed.
- Every Docker-dependent runtime check below is explicitly classified **NOT VERIFIED**.

---

## 2. Static Pre-Staging Inspection Results

| Inspection Item | File Checked | Configuration Finding | Static Status | Runtime Status |
| :--- | :--- | :--- | :---: | :---: |
| **Isolated Staging DB Default** | [`docker-compose.yml`](file:///D:/CyberShield/docker-compose.yml#L17) | `MYSQL_DATABASE: ${DB_NAME:-cybershield_staging}` — defaults safely to `cybershield_staging`, never touching `cybershield`. | **PASS** | **NOT VERIFIED** |
| **No Public DB / Backend Ports** | [`docker-compose.yml`](file:///D:/CyberShield/docker-compose.yml#L87-L109) | `db` (3306) and `backend` (5000) omit host `ports:`; only `frontend` publishes `${HTTP_PORT:-80}:80`. | **PASS** | **NOT VERIFIED** |
| **Image Secret Exclusion** | [`.dockerignore`](file:///D:/CyberShield/.dockerignore) | Excludes `.env`, `.env.local`, `.env.production`, `.env.staging`, `server/.env*`, `certs/`, `*.pem`, `*.key`, `tests/`, `*.md`, `server/backups`. | **PASS** | **NOT VERIFIED** |
| **Non-Root Backend Container** | [`Dockerfile`](file:///D:/CyberShield/Dockerfile#L62-L63) | Runs Express under `USER node` with `npm ci --omit=dev` (no test/dev dependencies in backend stage). | **PASS** | **NOT VERIFIED** |
| **Bounded Log Rotation** | [`docker-compose.yml`](file:///D:/CyberShield/docker-compose.yml#L31-L107) | `driver: "json-file"`, `max-size: "10m"`, `max-file: "5"` set on `db`, `backend`, and `frontend`. | **PASS** | **NOT VERIFIED** |
| **Deterministic Rollback Tags** | [`docker-compose.yml`](file:///D:/CyberShield/docker-compose.yml#L40-L88) | Explicit `image: cybershield-api:${IMAGE_TAG:-latest}` and `cybershield-web:${IMAGE_TAG:-latest}`. | **PASS** | **NOT VERIFIED** |
| **Startup Ordering & Volumes** | [`docker-compose.yml`](file:///D:/CyberShield/docker-compose.yml#L41-L113) | `backend` waits on `db` (`service_healthy`); `frontend` waits on `backend` (`service_healthy`); `cybershield_mysql_data` named volume configured. | **PASS** | **NOT VERIFIED** |

---

## 3. Container Checks Marked NOT VERIFIED (10 / 10)

The following Phase 5.9.5 live checks could not be executed locally because Docker Engine / Compose v2 is absent and are therefore **NOT VERIFIED**:
1. Image build (`backend` & `frontend` targets) — **NOT VERIFIED**
2. Image filesystem audit (`docker run --rm ... ls /app`) for `.env` / test exclusion — **NOT VERIFIED**
3. Staging Compose stack boot against `cybershield_staging` — **NOT VERIFIED**
4. MySQL container health transition — **NOT VERIFIED**
5. Backend `/api/health/ready` container readiness probe — **NOT VERIFIED**
6. Nginx static delivery on `/` and `/assets/` — **NOT VERIFIED**
7. Nginx `/api/` reverse-proxy forwarding — **NOT VERIFIED**
8. React SPA route refresh (`/dashboard`, `/admin`, `/safety-guide`) behind Nginx — **NOT VERIFIED**
9. Controlled container restart & recovery — **NOT VERIFIED**
10. MySQL persistent volume data retention across container recreate — **NOT VERIFIED**

---

## 4. Exact Commands for Docker-Enabled Staging Host

Run the following sequence on a Linux/Docker staging host (using `NODE_ENV=staging` and `DB_NAME=cybershield_staging`):

```bash
# 1. Prepare staging .env (generate random JWT_SECRET & DB passwords; NEVER reuse dev creds)
cp .env.production.example .env
# Set NODE_ENV=staging, DB_NAME=cybershield_staging, COOKIE_SECURE=false,
# COOKIE_SAMESITE=lax, CLIENT_ORIGIN=http://localhost, DB_SSL=false

# 2. Build frontend & backend images and verify no leaked secrets/tests inside images
docker compose --env-file .env build
docker run --rm --entrypoint sh cybershield-api:latest -c "ls -la /app/server && ls -la /app/server/src"

# 3. Tag baseline images for rollback testing, then launch staging stack
docker tag cybershield-api:latest cybershield-api:v1
docker tag cybershield-web:latest cybershield-web:v1
docker compose --env-file .env up -d

# 4. Verify container health, MySQL readiness, Nginx headers & SPA routes
docker compose ps
curl -i http://127.0.0.1/api/health/live
curl -i http://127.0.0.1/api/health/ready
curl -I http://127.0.0.1/
curl -I http://127.0.0.1/dashboard

# 5. Verify restart recovery & MySQL persistent volume retention
docker compose restart backend db
docker compose --env-file .env up -d --force-recreate backend frontend
docker compose ps
```
