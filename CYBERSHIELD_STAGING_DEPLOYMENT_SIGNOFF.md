# CyberShield — Controlled Staging Deployment & Validation Sign-Off

**Date:** 2026-11-30  
**Scope:** Controlled Staging Validation per User Approval Conditions (1–10)  
**Host Checked:** Local Windows Workstation (`D:\CyberShield`)  
**Development Database (`cybershield`):** Strictly Preserved (`users: 87`, `scans: 46`, `scan_locations: 16`)  
**Sign-Off Status:** **PARTIAL LOCAL VALIDATION COMPLETE — STAGING HOST / DOCKER / HTTPS SIGN-OFF PENDING (`HOLD PRODUCTION CUTOVER`)**

---

## 1. Executive Summary

Following approval for **controlled staging deployment and validation only**, all safe, locally executable checks were executed and documented while enforcing zero security bypasses and zero modification to the `cybershield` development database.

Because **Docker Engine (`docker`), Docker Compose v2, Nginx (`nginx`), WSL, OpenSSL, MySQL root/DBA `CREATE DATABASE` privileges, and external Cloud MySQL RDS credentials** are not present on this local Windows workstation:
- **MySQL 8.4 TLS + CA PEM Verification** (`TLS_AES_256_GCM_SHA384`) and **Invalid CA Rejection** (`HANDSHAKE_SSL_ERROR`), **database account isolation checks** (`SHOW GRANTS`), **non-destructive backup/restore safety gates**, and **372/372 automated application tests + `vite build`** are **PASS (Locally Verified)**.
- **Docker Compose staging (`cybershield_staging`), Nginx reverse proxy, live HTTPS + `Secure` HttpOnly browser cookie checks, staging restore execution, and external Cloud MySQL RDS TLS** remain **NOT VERIFIED** locally and represent active **BLOCKERs** preventing production sign-off until executed on a provisioned Docker/Linux staging host.

No public production deployment, DNS cutover, cloud provisioning, or destructive database restore was performed.

---

## 2. Actual Commands Executed & Observed Evidence

| # | Command / Action Executed | Outcome / Observed Evidence |
| :-: | :--- | :--- |
| **1** | `where.exe` & `wsl.exe` availability probe (`staging_probe.cjs`) | `docker: NOT_FOUND`, `nginx: NOT_FOUND`, `pm2: NOT_FOUND`, `openssl: NOT_FOUND`, `wsl`: Windows Subsystem for Linux is not installed. |
| **2** | Read-only MySQL inspection (`SHOW DATABASES`, `SHOW VARIABLES`) | Databases present: `cybershield`, `cybershield_test`, `information_schema`, `performance_schema`. MySQL 8.4 `datadir`: `C:\ProgramData\MySQL\MySQL Server 8.4\Data\`, `ssl_ca`: `ca.pem` (readable valid PEM). |
| **3** | Attempt isolated `CREATE DATABASE cybershield_staging` via `server/.env` (`cybershield_app`) | Blocked cleanly with `ER_DBACCESS_DENIED_ERROR` (`Access denied for user 'cybershield_app'@'localhost' to database 'cybershield_staging'`). Proves runtime `cybershield_app` lacks global `CREATE DATABASE` / `CREATE USER` privileges; no root password was guessed or bypassed. |
| **4** | `SHOW GRANTS FOR CURRENT_USER()` on `cybershield_test` | Verified `cybershield_app@localhost` grants are scoped strictly to `cybershield` and `cybershield_test` (`USAGE ON *.*`). |
| **5** | Local MySQL 8.4 TLS 1.3 + CA PEM verification (`verify_mysql_grants_and_tls.cjs` against `cybershield_test`) | `buildDbSslConfig({ NODE_ENV: 'staging', DB_SSL: 'true', DB_SSL_REJECT_UNAUTHORIZED: 'true', DB_CA_CERT_PATH: 'C:\ProgramData\MySQL\MySQL Server 8.4\Data\ca.pem' })` connected cleanly with `Ssl_cipher: TLS_AES_256_GCM_SHA384`, `ping: 1`. |
| **6** | Invalid CA certificate TLS rejection test (`rejectUnauthorized: true`, mismatched PEM) | Connection rejected cleanly with `INVALID_CA_REJECTED: HANDSHAKE_SSL_ERROR` (proves cert verification is enforced and not bypassed). |
| **7** | Backup & restore safeguard verification (previously verified on `cybershield_test`) | `backupDb.js --db=cybershield_test` created `390.06 KB` verified SQL dump; `restoreDb.js --db=cybershield --confirm` blocked (`Exit 1`, `[CRITICAL RESTORE SAFETY BLOCKER]`); `restoreDb.js` without `--confirm` aborted (`Exit 1`, `[SAFETY WARNING]`). |
| **8** | Automated regression & build (`npm test --prefix server`, `npm test`, `npm run build` — no source edits since) | Backend: **283 / 283 passed** (`cybershield_test`); Frontend: **89 / 89 passed**; Combined: **372 / 372 passed**; `vite build`: **1.66s**, 0 warnings. |
| **9** | Post-check development database integrity query (`cybershield`) | `DEV_DB_INTACT: {"user_count":87,"scan_count":46,"loc_count":16}` — 100% preserved. |

---

## 3. Compliance & Findings Matrix Across Conditions 1–10

| Condition | Requirement | Classification | Finding Details |
| :---: | :--- | :---: | :--- |
| **1** | Completely isolated `cybershield_staging` database | **NOT VERIFIED** *(Local)* / **BLOCKER** *(For Sign-Off)* | `cybershield_app` lacks global `CREATE DATABASE` privilege locally (`ER_DBACCESS_DENIED_ERROR`), and Docker Engine is absent to spin up `mysql:8.4` (`DB_NAME=cybershield_staging`). Must execute on Docker/DBA-enabled staging host. |
| **2** | Do not connect staging containers to `cybershield` dev DB | **PASS** | [`docker-compose.yml`](file:///D:/CyberShield/docker-compose.yml#L17-L57) defaults to `cybershield_staging`; zero staging containers were connected to `cybershield`. |
| **3** | Preserve all existing development records | **PASS** | Directly verified after all checks: `cybershield` retains `87` users, `46` scans, `16` scan_locations. |
| **4** | Separate staging credentials & secrets | **NEEDS IMPROVEMENT** *(Execution Pending)* | [`.env.production.example`](file:///D:/CyberShield/.env.production.example) and [`PHASE_5_9_5_DOCKER_STAGING_VALIDATION.md`](file:///D:/CyberShield/PHASE_5_9_5_DOCKER_STAGING_VALIDATION.md) mandate fresh secrets & privilege-separated accounts; live `.env` provisioning awaits staging host. |
| **5** | Do not expose staging services publicly | **PASS** | Zero ports exposed publicly; no cloud/DNS/server deployment executed. |
| **6** | Verify Docker image builds, Compose startup, container healthchecks & persistent storage | **NOT VERIFIED** / **BLOCKER** | `docker` and `wsl` are unavailable on this workstation (`NOT_FOUND`). All 10 live Docker container checks remain unverified locally. |
| **7** | Verify Nginx reverse proxy, HTTPS, SPA refresh, login/logout & Secure HttpOnly cookies | **NOT VERIFIED** / **BLOCKER** | `nginx` and `openssl` / TLS certificates are unavailable on this workstation (`NOT_FOUND`). Express/browser unit checks passed locally, but live Nginx + HTTPS + `Secure` cookie verification is not verified. |
| **8** | Verify Cloud MySQL TLS with CA validation (if authorized credentials available) | **NOT VERIFIED** *(Cloud)* / **PASS** *(Local MySQL 8.4 TLS)* | External Cloud MySQL credentials/CA are unavailable (**NOT VERIFIED**). Locally, real MySQL 8.4 TLS 1.3 (`TLS_AES_256_GCM_SHA384`) + CA PEM verification + invalid CA rejection (`HANDSHAKE_SSL_ERROR`) were verified against `cybershield_test`. |
| **9** | Backup & recovery tests only on staging resources | **NOT VERIFIED** *(On `cybershield_staging`)* / **PASS** *(Safeguards & `cybershield_test`)* | Because `cybershield_staging` could not be created locally without DBA/Docker, staging restore drill against `cybershield_staging` is **NOT VERIFIED**; zero destructive restore ran on `cybershield`. |
| **10** | Document all actual commands & verification evidence | **PASS** | All commands, errors (`ER_DBACCESS_DENIED_ERROR`, `docker: NOT_FOUND`), TLS cipher proof, and DB counts documented accurately above. |

---

## 4. Blocking Items Before Production Approval

1. **Docker & Compose Staging Execution (`BLOCKER` / `NOT VERIFIED`):** Execute `docker compose --env-file .env up -d --build` on a Docker-enabled staging host using `DB_NAME=cybershield_staging`, verify image contents (`.env`/tests excluded), container healthchecks (`db`, `backend /api/health/ready`, `frontend`), restart recovery, and `cybershield_mysql_data` volume persistence.
2. **Nginx Reverse Proxy, HTTPS & Browser Session Smoke Verification (`BLOCKER` / `NOT VERIFIED`):** Behind real TLS termination (`Certbot` / ALB / Cloudflare) and [`nginx.conf`](file:///D:/CyberShield/nginx.conf), verify `/`, `/assets/`, `/api/` headers, SPA hard refresh (`/dashboard`, `/admin`), and browser login/logout with `HttpOnly`, `Secure`, and `SameSite=Strict` cookies.
3. **Isolated Staging Restore Drill (`BLOCKER` / `NOT VERIFIED`):** Create a dump of `cybershield_staging` with `backupDb.js --db=cybershield_staging` and verify end-to-end table restoration via `restoreDb.js --db=cybershield_staging --confirm`.
4. **Managed Cloud MySQL TLS & Geo-IP Credentials (`NOT VERIFIED`):** Verify `DB_SSL=true` + provider CA PEM against the target managed cloud MySQL database and verify `GEOIP_API_KEY` HTTPS lookup in staging before enabling in production.

---

## 5. Exact Execution Checklist for the Docker/Linux Staging Host

Once on a host with **Docker Engine + Compose v2** (and **TLS certs / external HTTPS proxy**):

```bash
# 1. Create isolated staging .env (NEVER reuse dev JWT_SECRET or DB passwords)
cp .env.production.example .env
# Set: NODE_ENV=staging, DB_NAME=cybershield_staging, CLIENT_ORIGIN=https://<staging-host> (or http://localhost for HTTP-only check),
#      COOKIE_SECURE=true (with HTTPS) or false (only for local HTTP staging), COOKIE_SAMESITE=strict (or lax on HTTP),
#      JWT_SECRET=<64-byte-hex>, DB_USER=cybershield_app, DB_PASSWORD=<strong-staging-pass>, MYSQL_ROOT_PASSWORD=<strong-root-pass>

# 2. Build images, audit image contents for no leaked .env/tests, and launch stack
docker compose --env-file .env build
docker run --rm --entrypoint sh cybershield-api:latest -c "ls -la /app/server && ls -la /app/server/src"
docker tag cybershield-api:latest cybershield-api:prev
docker tag cybershield-web:latest cybershield-web:prev
docker compose --env-file .env up -d

# 3. Verify health, Nginx headers, SPA routes, & container restart persistence
docker compose ps
curl -i http://127.0.0.1/api/health/live
curl -i http://127.0.0.1/api/health/ready
curl -I http://127.0.0.1/dashboard
docker compose restart db backend frontend && docker compose ps

# 4. Run staging-only backup & recovery drill against cybershield_staging
docker compose exec backend node scripts/backupDb.js --db=cybershield_staging
# Inspect generated SQL filename under ./server/backups/, then test non-dev restore:
docker compose exec backend node scripts/restoreDb.js --file=/app/server/backups/<staging_backup>.sql --db=cybershield_staging --confirm
```

---

## 6. Sign-Off Gate

- **Production Deployment Status:** **NOT APPROVED FOR PUBLIC CUTOVER** until Blockers 1–4 above pass on an actual Docker/HTTPS staging host.
- Stopped after staging validation as instructed. **Awaiting your explicit direction and production deployment approval.**
