# CyberShield — Production Deployment & Operations Runbook

This guide documents the procedures for deploying, securing, monitoring, backing up, rolling back, and troubleshooting CyberShield across **Staging** and **Production** environments.

---

## 1. Prerequisites & Environment Variables

- **Runtime Requirements:** Node.js 22 LTS, MySQL 8.4 LTS, Nginx (or reverse proxy), and Docker Engine + Compose v2 (for containerized staging/hosting).
- **Secrets Generation:**
  ```bash
  cp .env.production.example .env
  node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
  ```
- **Staging vs. Production Policies:**
  - **Staging (Local HTTP Docker/VM):** Set `NODE_ENV=staging`, `COOKIE_SECURE=false`, `COOKIE_SAMESITE=lax`, `CLIENT_ORIGIN=http://localhost`, `DB_SSL=false`.
  - **Production (Mandatory HTTPS & TLS):** `validateEnv.js` strictly enforces:
    - `COOKIE_SECURE=true` (setting `false` fails startup)
    - `CLIENT_ORIGIN` mandatory with `https://` protocol (`http://` or empty fails startup)
    - `DB_SSL=true` and `DB_SSL_REJECT_UNAUTHORIZED` cannot be `false` (plaintext or unverified DB TLS fails startup)
    - `COOKIE_SAMESITE=strict` (recommended for same-origin reverse proxy) and `TRUST_PROXY=1` (or `2` behind CDN + LB).
  - **Cross-Domain Hosting Caution:** Avoid `COOKIE_SAMESITE=none` unless frontend and backend sit on separate domains over HTTPS; `SameSite=Strict` behind a unified Nginx origin provides stronger CSRF resistance.
- **Geo-IP HTTPS Requirement:** Set `GEOIP_API_KEY` (uses `https://pro.ip-api.com`) or an `https://` `GEOIP_PROVIDER_URL` in production. Unconfigured or plaintext `http://` providers fail closed safely without breaking scans.
- **Admin Bootstrap:** Leave `ADMIN_BOOTSTRAP_SECRET` blank in steady-state production so `POST /api/auth/admin-bootstrap` stays disabled (`410 Gone`).

---

## 2. Database Provisioning, Schema Initialization & SSL

### Standalone VM / Managed Cloud MySQL Setup (Privilege-Separated Accounts)
1. **Create Database, Runtime User (Least-Privilege DML Only), & Migration User (DDL):**
   > Never grant `ALTER`, `INDEX`, `CREATE`, or `DROP` to the runtime application account (`cybershield_app`). Restrict host access to your VPC subnet or localhost rather than wildcard `'%'`.
   ```sql
   CREATE DATABASE cybershield CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

   -- 1. Runtime account (SELECT, INSERT, UPDATE only — matches actual Express queries)
   CREATE USER 'cybershield_app'@'10.0.%' IDENTIFIED BY 'STRONG_RUNTIME_PASSWORD';
   GRANT SELECT, INSERT, UPDATE ON cybershield.* TO 'cybershield_app'@'10.0.%';

   -- 2. Dedicated migration account (used only by `npm --prefix server run migrate` / schema init)
   CREATE USER 'cybershield_migrator'@'10.0.%' IDENTIFIED BY 'STRONG_MIGRATION_PASSWORD';
   GRANT SELECT, INSERT, ALTER, INDEX, CREATE ON cybershield.* TO 'cybershield_migrator'@'10.0.%';
   FLUSH PRIVILEGES;
   ```
2. **Initialize Base Schema (`schema.sql`) Using Migration Account:**
   ```bash
   mysql -h <DB_HOST> -u cybershield_migrator -p --ssl-mode=VERIFY_IDENTITY cybershield < server/src/db/schema.sql
   ```
3. **Configure Application & Backup SSL:**
   - Download your provider's CA bundle (e.g. AWS RDS global bundle) to `/etc/ssl/cybershield/rds-ca-bundle.pem`.
   - Set `DB_SSL=true`, `DB_SSL_REJECT_UNAUTHORIZED=true`, and `DB_CA_CERT_PATH=/etc/ssl/cybershield/rds-ca-bundle.pem`.
   - Both the Express pool (`connection.js`) and `backupDb.js`/`restoreDb.js` enforce this CA configuration automatically.

### Idempotent Index Verification (Migration Account)
```bash
MIGRATION_DB_USER=cybershield_migrator MIGRATION_DB_PASSWORD='...' npm --prefix server run migrate
```
(`migrate.js` uses `MIGRATION_DB_USER` when provided and acquires a session-scoped MySQL `GET_LOCK` advisory lock. Set `SKIP_STARTUP_MIGRATIONS=true` on runtime instances when using strict runtime/migration privilege separation.)

---

## 3. Staging & Production Deployment Paths

### Option A: Docker Compose Stack (Internal HTTP Behind External TLS Proxy)
`docker-compose.yml` keeps MySQL isolated on `cybershield_net` (never exposed publicly) and exposes Nginx HTTP port `${HTTP_PORT:-80}:80` intended to sit behind an external TLS terminator (Cloudflare, AWS ALB, or host Nginx + Certbot).

1. **Build and Start Stack:**
   ```bash
   docker compose --env-file .env up -d --build
   ```
2. **If Mounting Custom MySQL CA Certs into Backend:**
   Uncomment `- ./certs:/etc/ssl/cybershield:ro` in `docker-compose.yml` under `backend.volumes` and set `DB_CA_CERT_PATH=/etc/ssl/cybershield/<ca.pem>`.

### Option B: Linux VM (Ubuntu 24.04 + Host Nginx + Certbot TLS + PM2)
1. **Build Frontend Static Bundle:**
   ```bash
   VITE_API_BASE_URL="" npm run build
   sudo mkdir -p /var/www/cybershield
   sudo cp -r dist/* /var/www/cybershield/
   ```
2. **Start Single-Instance Backend (`ecosystem.config.cjs`):**
   > PM2 intentionally uses `instances: 1` (`fork` mode) because `rateLimiter.js` uses in-memory `MemoryStore`. Migrating to multi-instance cluster mode requires provisioning Redis (`rate-limit-redis`).
   ```bash
   npm ci --omit=dev --prefix server
   pm2 start ecosystem.config.cjs --env production
   pm2 save && pm2 startup
   ```
3. **Configure Host Nginx & TLS Termination (HTTPS + HTTP→HTTPS Redirect):**
   - Copy `nginx.conf` to `/etc/nginx/sites-available/cybershield`, point `upstream cybershield_api` to `127.0.0.1:5000`, and set `root /var/www/cybershield`.
   - Provision TLS and automatic HTTP→HTTPS (`301`) redirect:
     ```bash
     sudo certbot --nginx -d cybershield.example.com --redirect
     sudo nginx -t && sudo systemctl reload nginx
     ```
   - Ensure `Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"` is present on TLS responses and security headers are preserved in every `location` block that uses `add_header`.

---

## 4. Health, Liveness & Readiness Verification

- **Liveness (`GET /api/health/live`):** Returns `200 OK` if the Node.js event loop is alive (zero DB dependency).
- **Readiness (`GET /api/health/ready`):** Pings MySQL; returns **`200 OK`** when connected and **`503 Service Unavailable`** (`status: "not_ready"`) if MySQL is unreachable. Docker `HEALTHCHECK` probes this readiness endpoint.
- **Combined Diagnostic (`GET /api/health`):** Returns process status plus pool metrics (`totalConnections`, `freeConnections`, `queuedRequests`).

```bash
curl -fsS http://127.0.0.1/api/health/live
curl -fsS http://127.0.0.1/api/health/ready
```

---

## 5. Logging & Monitoring

- **Correlation IDs:** Every API request receives/propagates an `X-Request-Id` UUID header logged via `server/src/utils/logger.js` (credentials, JWTs, and raw IPs are automatically redacted).
- **Log Inspection & Rotation:**
  - Docker: `docker compose logs -f --tail=200 backend` (configure Docker `json-file` log driver `max-size: "10m"`, `max-file: "5"` in daemon config).
  - PM2: `pm2 logs cybershield-api` (install `pm2-logrotate` on VMs).
- **Alerting Triggers:** Alert on sustained `statusCode: 503` on `/api/health/ready`, `statusCode: 500` bursts, `queuedRequests > 20`, or disk usage > 80%.

---

## 6. Backup & Restore Procedures

### Automated Backups
```bash
npm --prefix server run backup
# Dumps schema + rows using DB_SSL settings into server/backups/<db>_backup_<timestamp>.sql
# Automatically verifies non-zero size and SQL header/footer integrity.
```
Schedule nightly cron (`0 2 * * *`) and sync `server/backups/` to encrypted offsite object storage (e.g. S3/B2).

### Safe Restoration (3 Mandatory Safeguards for Protected Databases)
`restoreDb.js` enforces `--db=<name>` and blocks accidental overwrites on `cybershield`, `cybershield_production`, or when `NODE_ENV=production` unless **all three** safeguards are explicitly supplied:
```bash
# Always test restore into an isolated staging DB first:
node server/scripts/restoreDb.js --file=server/backups/<backup>.sql --db=cybershield_staging --confirm

# Protected production/dev database emergency restore (destroys current target tables):
ALLOW_DESTRUCTIVE_RESTORE=true node server/scripts/restoreDb.js \
  --file=server/backups/<backup>.sql \
  --db=cybershield \
  --force-target-database=cybershield \
  --confirm
```

---

## 7. Rollback & Container Recovery Procedures

### Application Rollback
1. **Docker Compose:**
   - Tag known-good images prior to rollout (`docker tag cybershield-api:latest cybershield-api:prev` and `docker tag cybershield-web:latest cybershield-web:prev`).
   - On regression: roll back deterministically without rebuilding using `IMAGE_TAG=prev docker compose --env-file .env up -d --no-build`.
2. **VM + PM2:**
   - Keep the previous `dist/` tarball (`tar -czf dist.prev.tar.gz /var/www/cybershield`).
   - Restore previous code checkout + `dist.prev.tar.gz`, run `npm ci --omit=dev --prefix server`, and `pm2 reload cybershield-api`.
3. **Database Rollback:**
   - Before any future schema change, create a pre-change backup (`npm --prefix server run backup`). Restore via `restoreDb.js` only if schema incompatibility occurred.

### Container Recovery
```bash
# Inspect failing container logs & health status
docker compose ps
docker compose logs --tail=100 backend

# Restart unhealthy backend or recreate stack without deleting MySQL volume
docker compose restart backend
docker compose up -d --force-recreate backend frontend
```

---

## 8. Troubleshooting Guide

| Symptom | Likely Cause | Diagnosis & Resolution |
| :--- | :--- | :--- |
| **Backend container stays `unhealthy` (503 on `/api/health/ready`)** | MySQL unreachable, wrong `DB_PASSWORD`, or missing `DB_CA_CERT_PATH` when `DB_SSL=true`. | Check `docker compose logs backend`; verify `DB_HOST`, `DB_USER`, and mounted CA certificate path. |
| **Startup exits with `COOKIE_SECURE cannot be "false"`** | `NODE_ENV=production` paired with `COOKIE_SECURE=false`. | Enable HTTPS and set `COOKIE_SECURE=true`, or use `NODE_ENV=staging` for local HTTP staging. |
| **Login succeeds (200) but `/api/auth/me` returns 401** | Browser dropped `Secure` cookie on HTTP, or `SameSite=Strict` blocked cross-domain API request. | Ensure HTTPS matches `COOKIE_SECURE=true`, or route frontend and `/api/` under one Nginx origin. |
| **CORS blocked (HTTP 403)** | `CLIENT_ORIGIN` does not match browser `Origin` (scheme, domain, or port mismatch, or trailing slash). | Update `CLIENT_ORIGIN` in `.env` to exact origin (`https://domain.com`) and restart backend. |
| **502 Bad Gateway from Nginx** | Backend crashed on startup (`assertEnv` failure) or upstream port/host mismatch. | Check `docker compose logs backend` / `pm2 logs`; verify Nginx `upstream cybershield_api` (`backend:5000` in Docker, `127.0.0.1:5000` on VM). |
| **Frequent 429 Rate Limit errors behind proxy** | `TRUST_PROXY` disabled (`false`) or misconfigured, attributing proxy IP to all users. | Set `TRUST_PROXY=1` (single Nginx/ALB) or `TRUST_PROXY=2` (Cloudflare + ALB). |
