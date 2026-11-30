/**
 * CyberShield Phase 5.9.4 — Production Blocker Remediation & Hardening Tests
 *
 * Covers:
 *  - V-07: Liveness (/api/health/live) vs Readiness (/api/health/ready) DB-connected & 503 DB-down
 *  - V-08: Explicit production/staging cookie security, mandatory HTTPS CLIENT_ORIGIN, & SameSite=None validation
 *  - V-09: Shared DB TLS/SSL helper (sslConfig.js), mandatory prod TLS, CA path checks, and restoreDb.js 3-layer safeguard
 *  - V-10/V-12/I: Docker Compose log rotation, rollback tags, staging DB default, .gitignore/.dockerignore, & Nginx headers
 *  - V-13/B: PM2 single-instance safety, privilege-separated startup migration handling, & MySQL advisory-locked migrations
 *  - V-14/G: Production CSP stripping localhost & 'unsafe-inline' scripts
 *  - V-15/H: Geo-IP HTTPS-only transport fail-closed enforcement
 */

'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawnSync } = require('node:child_process');

const { assertDatabaseIsolated, ensureTestDatabaseReady } = require('./testDbHelper');

process.env.NODE_ENV = 'test';
process.env.PORT = '0';
process.env.DB_NAME = 'cybershield_test';
process.env.JWT_SECRET = 'phase594_test_secret_key_minimum_32_characters_long';

assertDatabaseIsolated();

const app = require('../index');
const healthRouter = require('../routes/health');
const authRouter = require('../routes/auth');
const { validateEnv } = require('../config/validateEnv');
const { buildDbSslConfig } = require('../db/sslConfig');
const { closePool } = require('../db/connection');
const { applyPerformanceIndexes } = require('../db/migrate');
const { resolveGeoIp, clearGeoIpCache } = require('../services/geoIpService');

let server;

function request(method, reqPath) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: server.address().port,
        path: reqPath,
        method,
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(raw), headers: res.headers });
          } catch {
            resolve({ status: res.statusCode, body: raw, headers: res.headers });
          }
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

describe('Phase 5.9.4 — Production Blocker Remediation Verification', () => {
  before(async () => {
    await ensureTestDatabaseReady();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closePool();
  });

  // ── V-07: Liveness & Database-Aware Readiness ──────────────────────────────
  describe('V-07: Health Liveness & Readiness Probes', () => {
    test('GET /api/health/live returns 200 alive even when DB probe reports unavailable', async () => {
      const originalProbe = healthRouter._probeDatabase;
      healthRouter._probeDatabase = async () => ({
        dbStatus: 'unavailable',
        dbLatencyMs: null,
        poolMetrics: { initialized: false },
      });
      try {
        const res = await request('GET', '/api/health/live');
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        assert.strictEqual(res.body.status, 'alive');
      } finally {
        healthRouter._probeDatabase = originalProbe;
      }
    });

    test('GET /api/health/ready returns 200 ready when MySQL responds to ping', async () => {
      const res = await request('GET', '/api/health/ready');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.status, 'ready');
      assert.strictEqual(res.body.database, 'connected');
      assert.strictEqual(typeof res.body.dbLatencyMs, 'number');
    });

    test('GET /api/health/ready returns 503 not_ready without leaking credentials when DB is disconnected', async () => {
      const originalProbe = healthRouter._probeDatabase;
      healthRouter._probeDatabase = async () => ({
        dbStatus: 'unavailable',
        dbLatencyMs: null,
        poolMetrics: { initialized: true, totalConnections: 0, freeConnections: 0, queuedRequests: 0 },
      });
      try {
        const res = await request('GET', '/api/health/ready');
        assert.strictEqual(res.status, 503);
        assert.strictEqual(res.body.success, false);
        assert.strictEqual(res.body.status, 'not_ready');
        assert.strictEqual(res.body.database, 'unavailable');
        const serialized = JSON.stringify(res.body);
        assert.ok(!serialized.includes('password'), 'Must not leak DB credentials');
        assert.ok(!serialized.includes('ECONNREFUSED'), 'Must not leak raw error codes');
      } finally {
        healthRouter._probeDatabase = originalProbe;
      }
    });
  });

  // ── V-08 & Part 2-A: Production & Staging Cookie / Origin Policy ───────────
  describe('V-08: Explicit Cookie & Environment Security Policy', () => {
    const baseEnv = {
      JWT_SECRET: 'a'.repeat(64),
      DB_HOST: 'localhost',
      DB_USER: 'cybershield_app',
      DB_NAME: 'cybershield_test',
    };

    const validProdEnv = {
      ...baseEnv,
      NODE_ENV: 'production',
      CLIENT_ORIGIN: 'https://cybershield.example.com',
      COOKIE_SECURE: 'true',
      DB_SSL: 'true',
      DB_SSL_REJECT_UNAUTHORIZED: 'true',
    };

    test('validateEnv rejects COOKIE_SECURE="false" when NODE_ENV="production"', () => {
      const res = validateEnv({ ...validProdEnv, COOKIE_SECURE: 'false' });
      assert.strictEqual(res.valid, false);
      assert.ok(res.errors.some((e) => e.includes('COOKIE_SECURE cannot be "false"')));
    });

    test('validateEnv enforces mandatory HTTPS CLIENT_ORIGIN when NODE_ENV="production"', () => {
      const missingOrigin = validateEnv({ ...validProdEnv, CLIENT_ORIGIN: '' });
      assert.strictEqual(missingOrigin.valid, false);
      assert.ok(missingOrigin.errors.some((e) => e.includes('CLIENT_ORIGIN is required')));

      const httpOrigin = validateEnv({ ...validProdEnv, CLIENT_ORIGIN: 'http://cybershield.example.com' });
      assert.strictEqual(httpOrigin.valid, false);
      assert.ok(httpOrigin.errors.some((e) => e.includes('CLIENT_ORIGIN must use https:')));
    });

    test('validateEnv accepts NODE_ENV="staging" with COOKIE_SECURE="false" and COOKIE_SAMESITE="lax"', () => {
      const res = validateEnv({
        ...baseEnv,
        NODE_ENV: 'staging',
        COOKIE_SECURE: 'false',
        COOKIE_SAMESITE: 'lax',
      });
      assert.strictEqual(res.valid, true, `Expected staging config to pass: ${res.errors.join('; ')}`);
    });

    test('validateEnv rejects COOKIE_SAMESITE="none" without COOKIE_SECURE="true"', () => {
      const res1 = validateEnv({
        ...baseEnv,
        NODE_ENV: 'staging',
        COOKIE_SECURE: 'false',
        COOKIE_SAMESITE: 'none',
      });
      assert.strictEqual(res1.valid, false);
      assert.ok(res1.errors.some((e) => e.includes('COOKIE_SAMESITE="none" requires COOKIE_SECURE="true"')));

      const res2 = validateEnv({
        ...validProdEnv,
        COOKIE_SAMESITE: 'none',
      });
      assert.strictEqual(res2.valid, true, `Expected prod HTTPS SameSite=none to pass: ${res2.errors.join('; ')}`);
    });

    test('cookieOptions enforces secure:true in production and honors staging HTTP policy', () => {
      const prodOpts = authRouter.cookieOptions({ NODE_ENV: 'production', COOKIE_SECURE: 'false' });
      assert.strictEqual(prodOpts.httpOnly, true);
      assert.strictEqual(prodOpts.secure, true);
      assert.strictEqual(prodOpts.sameSite, 'strict');

      const stagingOpts = authRouter.cookieOptions({
        NODE_ENV: 'staging',
        COOKIE_SECURE: 'false',
        COOKIE_SAMESITE: 'lax',
      });
      assert.strictEqual(stagingOpts.httpOnly, true);
      assert.strictEqual(stagingOpts.secure, false);
      assert.strictEqual(stagingOpts.sameSite, 'lax');

      const noneOpts = authRouter.cookieOptions({ NODE_ENV: 'staging', COOKIE_SAMESITE: 'none' });
      assert.strictEqual(noneOpts.secure, true);
      assert.strictEqual(noneOpts.sameSite, 'none');
    });
  });

  // ── V-09 & Part 2-C: Database SSL Helper & Restore Safeguards ──────────────
  describe('V-09: Database SSL Configuration & Restore Safety Gates', () => {
    test('buildDbSslConfig & validateEnv prevent plaintext DB or disabled cert checks in production', () => {
      const baseProd = {
        JWT_SECRET: 'a'.repeat(64),
        DB_HOST: 'rds.example.com',
        DB_USER: 'cybershield_app',
        DB_NAME: 'cybershield',
        NODE_ENV: 'production',
        CLIENT_ORIGIN: 'https://cybershield.example.com',
        COOKIE_SECURE: 'true',
      };

      const plaintextCheck = validateEnv({ ...baseProd, DB_SSL: 'false' });
      assert.strictEqual(plaintextCheck.valid, false);
      assert.ok(plaintextCheck.errors.some((e) => e.includes('DB_SSL must be "true"')));

      const insecureVerifyCheck = validateEnv({
        ...baseProd,
        DB_SSL: 'true',
        DB_SSL_REJECT_UNAUTHORIZED: 'false',
      });
      assert.strictEqual(insecureVerifyCheck.valid, false);
      assert.ok(insecureVerifyCheck.errors.some((e) => e.includes('DB_SSL_REJECT_UNAUTHORIZED cannot be "false"')));

      assert.throws(
        () => buildDbSslConfig({ NODE_ENV: 'production', DB_SSL: 'false' }),
        /plaintext database connections are disallowed/
      );
      assert.throws(
        () => buildDbSslConfig({ NODE_ENV: 'production', DB_SSL: 'true', DB_SSL_REJECT_UNAUTHORIZED: 'false' }),
        /forbidden in production/
      );
    });

    test('buildDbSslConfig disables SSL in dev/staging by default and enforces strict cert checks when DB_SSL="true"', () => {
      assert.strictEqual(buildDbSslConfig({ NODE_ENV: 'staging', DB_SSL: 'false' }), undefined);
      const ssl = buildDbSslConfig({ NODE_ENV: 'production', DB_SSL: 'true' });
      assert.deepStrictEqual(ssl, { rejectUnauthorized: true });
    });

    test('buildDbSslConfig & validateEnv reject missing DB_CA_CERT_PATH', () => {
      const missingPath = path.join(os.tmpdir(), `nonexistent_ca_${Date.now()}.pem`);
      assert.throws(() => buildDbSslConfig({ DB_SSL: 'true', DB_CA_CERT_PATH: missingPath }), /does not exist/);

      const envCheck = validateEnv({
        JWT_SECRET: 'a'.repeat(64),
        DB_HOST: 'localhost',
        DB_USER: 'app',
        DB_NAME: 'cybershield_test',
        DB_SSL: 'true',
        DB_CA_CERT_PATH: missingPath,
      });
      assert.strictEqual(envCheck.valid, false);
      assert.ok(envCheck.errors.some((e) => e.includes('DB_CA_CERT_PATH')));
    });

    test('buildDbSslConfig loads valid PEM CA certificate and rejects invalid non-PEM files', () => {
      const tmpCert = path.join(os.tmpdir(), `cybershield_test_ca_${Date.now()}.pem`);
      const badCert = path.join(os.tmpdir(), `cybershield_bad_ca_${Date.now()}.pem`);
      const pem = '-----BEGIN CERTIFICATE-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\n-----END CERTIFICATE-----\n';
      fs.writeFileSync(tmpCert, pem, 'utf8');
      fs.writeFileSync(badCert, 'not-a-valid-pem-certificate', 'utf8');
      try {
        const ssl = buildDbSslConfig({ DB_SSL: 'true', DB_CA_CERT_PATH: tmpCert });
        assert.strictEqual(ssl.rejectUnauthorized, true);
        assert.strictEqual(ssl.ca, pem);
        assert.throws(() => buildDbSslConfig({ DB_SSL: 'true', DB_CA_CERT_PATH: badCert }), /not a valid PEM/);
      } finally {
        fs.unlinkSync(tmpCert);
        fs.unlinkSync(badCert);
      }
    });

    test('restoreDb.js blocks destructive restore on protected database without all 3 safeguards', () => {
      const restoreScript = path.resolve(__dirname, '../../scripts/restoreDb.js');
      const result = spawnSync(
        process.execPath,
        [restoreScript, '--file=dummy.sql', '--db=cybershield', '--confirm'],
        {
          encoding: 'utf8',
          env: { ...process.env, ALLOW_DESTRUCTIVE_RESTORE: 'false' },
        }
      );
      assert.notStrictEqual(result.status, 0);
      assert.ok(result.stderr.includes('CRITICAL RESTORE SAFETY BLOCKER'));
    });
  });

  // ── V-10 / V-12 / Part 2-A, D, I: Packaging, Ignore Rules, Nginx & Compose ─
  describe('V-10 & V-12: Packaging, Secret Exclusions, Nginx Headers & Compose Hardening', () => {
    const repoRoot = path.resolve(__dirname, '../../..');

    test('.gitignore and .dockerignore strictly exclude .env.production, .env.staging, and private cert artifacts', () => {
      const gitignore = fs.readFileSync(path.join(repoRoot, '.gitignore'), 'utf8');
      const dockerignore = fs.readFileSync(path.join(repoRoot, '.dockerignore'), 'utf8');

      for (const pattern of ['.env.production', '.env.staging', 'server/.env.production', 'server/.env.staging', '*.pem', '*.key']) {
        assert.ok(gitignore.includes(pattern), `.gitignore missing ${pattern}`);
        assert.ok(dockerignore.includes(pattern), `.dockerignore missing ${pattern}`);
      }
    });

    test('nginx.conf disables server_tokens and secures /, /assets/, /api/, and error responses without caching APIs', () => {
      const nginx = fs.readFileSync(path.join(repoRoot, 'nginx.conf'), 'utf8');
      assert.ok(nginx.includes('server_tokens off;'));
      assert.ok(nginx.includes('Cache-Control "no-store, no-cache, must-revalidate, private" always;'));
      assert.ok(nginx.includes('proxy_no_cache 1;'));
      assert.ok(nginx.includes('X-Frame-Options "SAMEORIGIN" always;'));
      assert.ok(nginx.includes('X-Content-Type-Options "nosniff" always;'));
      assert.ok(nginx.includes('Referrer-Policy "strict-origin-when-cross-origin" always;'));
    });

    test('docker-compose.yml uses staging DB default, bounded json-file logging, and rollback IMAGE_TAG', () => {
      const compose = fs.readFileSync(path.join(repoRoot, 'docker-compose.yml'), 'utf8');
      assert.ok(compose.includes('cybershield_staging'), 'Staging compose must not default to dev DB');
      assert.ok(compose.includes('${IMAGE_TAG:-latest}'), 'Compose must support deterministic rollback image tags');
      assert.ok(compose.includes('driver: "json-file"'), 'Compose must configure bounded json-file logging');
      assert.ok(compose.includes('max-size: "10m"'));
      assert.ok(compose.includes('max-file: "5"'));
    });
  });

  // ── V-13: PM2 Single-Instance Config & Advisory-Locked Migration ───────────
  describe('V-13: PM2 Fork Safety & Concurrent Migration Lock', () => {
    test('ecosystem.config.cjs enforces instances: 1 in fork mode for MemoryStore rate-limit safety', () => {
      const ecosystem = require('../../../ecosystem.config.cjs');
      assert.strictEqual(ecosystem.apps[0].instances, 1);
      assert.strictEqual(ecosystem.apps[0].exec_mode, 'fork');
    });

    test('applyPerformanceIndexes completes cleanly in startupMode using MySQL advisory lock', async () => {
      await applyPerformanceIndexes({ startupMode: true });
      assert.ok(true);
    });
  });

  // ── V-14: Production CSP Policy ────────────────────────────────────────────
  describe('V-14: Production Content-Security-Policy Hardening', () => {
    test('buildCspDirectives removes unsafe-inline scriptSrc and localhost connectSrc in production', () => {
      const prodCsp = app.buildCspDirectives({ NODE_ENV: 'production' });
      assert.ok(!prodCsp.scriptSrc.includes("'unsafe-inline'"), 'Production scriptSrc must not allow unsafe-inline');
      assert.deepStrictEqual(prodCsp.scriptSrc, ["'self'"]);
      assert.ok(!prodCsp.connectSrc.includes('http://localhost:*'), 'Production connectSrc must not allow localhost');
      assert.ok(!prodCsp.connectSrc.includes('ws://localhost:*'), 'Production connectSrc must not allow ws://localhost');

      const devCsp = app.buildCspDirectives({ NODE_ENV: 'development' });
      assert.ok(devCsp.connectSrc.includes('http://localhost:*'), 'Development connectSrc preserves localhost');
    });
  });

  // ── V-15: Geo-IP Transport Security ────────────────────────────────────────
  describe('V-15: Geo-IP HTTPS-Only Transport Enforcement', () => {
    test('resolveGeoIp fails closed for public IP when no HTTPS provider or API key is configured', async () => {
      clearGeoIpCache();
      const origKey = process.env.GEOIP_API_KEY;
      const origUrl = process.env.GEOIP_PROVIDER_URL;
      delete process.env.GEOIP_API_KEY;
      delete process.env.GEOIP_PROVIDER_URL;

      try {
        const result = await resolveGeoIp('8.8.8.8');
        assert.strictEqual(result, null, 'Must fail closed without silently calling plaintext http://ip-api.com');
      } finally {
        if (origKey !== undefined) process.env.GEOIP_API_KEY = origKey;
        if (origUrl !== undefined) process.env.GEOIP_PROVIDER_URL = origUrl;
        clearGeoIpCache();
      }
    });

    test('resolveGeoIp rejects plaintext http:// GEOIP_PROVIDER_URL and permits https:// providers', async () => {
      clearGeoIpCache();
      const origUrl = process.env.GEOIP_PROVIDER_URL;
      const origFetch = global.fetch;

      try {
        process.env.GEOIP_PROVIDER_URL = 'http://insecure-geoip.example.com/json/{ip}';
        let fetchCalled = false;
        global.fetch = async () => {
          fetchCalled = true;
          throw new Error('Should never fetch plaintext HTTP URL');
        };
        const insecureRes = await resolveGeoIp('1.1.1.1');
        assert.strictEqual(insecureRes, null);
        assert.strictEqual(fetchCalled, false, 'Plaintext HTTP Geo-IP provider must never be called');

        process.env.GEOIP_PROVIDER_URL = 'https://secure-geoip.example.com/json/{ip}';
        global.fetch = async (url) => {
          assert.ok(url.startsWith('https://secure-geoip.example.com/json/'));
          return {
            ok: true,
            json: async () => ({
              status: 'success',
              lat: 37.7749,
              lon: -122.4194,
              city: 'San Francisco',
              regionName: 'California',
              country: 'United States',
              countryCode: 'US',
            }),
          };
        };
        const secureRes = await resolveGeoIp('1.1.1.1');
        assert.strictEqual(secureRes.location_source, 'GEO_IP');
        assert.strictEqual(secureRes.city, 'San Francisco');
      } finally {
        global.fetch = origFetch;
        if (origUrl !== undefined) process.env.GEOIP_PROVIDER_URL = origUrl;
        else delete process.env.GEOIP_PROVIDER_URL;
        clearGeoIpCache();
      }
    });
  });
});
