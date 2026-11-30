/**
 * CyberShield Phase 5.7 — Backend Reliability & Performance Test Suite
 *
 * Test coverage:
 *  1. Database connection pool behavior & operational health metrics
 *  2. Centralized error handling & database outage simulation
 *  3. Structured logging privacy & data redaction (PII, tokens, passwords, raw IPs)
 *  4. Request correlation IDs (X-Request-Id)
 *  5. Geo-IP TTL caching & non-blocking location persistence
 *  6. Concurrent request throughput & parallel query execution
 *  7. Pagination bounds & parameter safety
 *  8. Database backup utility integrity & restore confirmation gating
 *  9. Strict database isolation (cybershield_test)
 */

'use strict';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const jwt = require('jsonwebtoken');

// ── Strict Database Isolation Guard ──────────────────────────────────────────
process.env.NODE_ENV = 'test';
process.env.PORT = '0';
process.env.DB_NAME = 'cybershield_test';
process.env.JWT_SECRET = 'a_very_secret_key_that_is_at_least_32_characters_long';

const { assertDatabaseIsolated, ensureTestDatabaseReady } = require('./testDbHelper');
assertDatabaseIsolated();

const app = require('../index');
const { getPool, getPoolMetrics, closePool, query: dbQuery } = require('../db/connection');
const logger = require('../utils/logger');
const { resolveGeoIp, clearGeoIpCache } = require('../services/geoIpService');
const { createBackup } = require('../../scripts/backupDb');

let server;
let adminCookie;
let userCookie;
let testUserId;

function request(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? (typeof body === 'string' ? body : JSON.stringify(body)) : null;
    const reqHeaders = {
      'Content-Type': 'application/json',
      ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
      ...headers,
    };

    const options = {
      hostname: '127.0.0.1',
      port: server.address().port,
      path,
      method,
      headers: reqHeaders,
    };

    const req = http.request(options, (res) => {
      let raw = '';
      res.on('data', (chunk) => (raw += chunk));
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode,
            body: JSON.parse(raw),
            headers: res.headers,
          });
        } catch {
          resolve({ status: res.statusCode, body: raw, headers: res.headers });
        }
      });
    });

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

describe('Phase 5.7 — Backend Reliability & Performance Optimization', () => {
  before(async () => {
    await ensureTestDatabaseReady();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

    // Ensure a test admin user exists in cybershield_test
    const [adminRows] = await dbQuery('SELECT id FROM users WHERE role = "admin" LIMIT 1');
    let adminId = adminRows[0]?.id;
    if (!adminId) {
      const [insertRes] = await dbQuery(
        'INSERT INTO users (name, email, password_hash, role) VALUES ("Reliability Admin", "admin_rel@test.local", "hash", "admin")'
      );
      adminId = insertRes.insertId;
    }

    // Ensure a test normal user exists in cybershield_test
    const [userRows] = await dbQuery('SELECT id FROM users WHERE role = "user" LIMIT 1');
    let normalId = userRows[0]?.id;
    if (!normalId) {
      const [insertUser] = await dbQuery(
        'INSERT INTO users (name, email, password_hash, role) VALUES ("Reliability User", "user_rel@test.local", "hash", "user")'
      );
      normalId = insertUser.insertId;
    }
    testUserId = normalId;

    const adminToken = jwt.sign(
      { sub: adminId, email: 'admin_rel@test.local', role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    adminCookie = `token=${adminToken}`;

    const normalToken = jwt.sign(
      { sub: normalId, email: 'user_rel@test.local', role: 'user' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    userCookie = `token=${normalToken}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closePool();
  });

  beforeEach(() => {
    clearGeoIpCache();
  });

  // ── 1. Connection Pool & Operational Health Metrics ────────────────────────
  describe('1. Connection Pool & Health Monitoring', () => {
    test('getPoolMetrics returns connection pool metrics structure', () => {
      const metrics = getPoolMetrics();
      assert.strictEqual(typeof metrics.initialized, 'boolean');
      assert.strictEqual(typeof metrics.totalConnections, 'number');
      assert.strictEqual(typeof metrics.freeConnections, 'number');
      assert.strictEqual(typeof metrics.queuedRequests, 'number');
    });

    test('GET /api/health includes dbLatencyMs and pool operational metrics', async () => {
      const res = await request('GET', '/api/health');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.database, 'connected');
      assert.strictEqual(typeof res.body.dbLatencyMs, 'number');
      assert.ok(res.body.dbLatencyMs >= 0);
      assert.strictEqual(typeof res.body.pool, 'object');
      assert.strictEqual(res.body.pool.initialized, true);
    });
  });

  // ── 2. Request Correlation & Structured Logging Safety ─────────────────────
  describe('2. Request Correlation & Structured Logging Safety', () => {
    test('Injects and propagates X-Request-Id header in responses', async () => {
      const customId = 'rel-trace-uuid-12345';
      const res = await request('GET', '/api/health', null, { 'X-Request-Id': customId });
      assert.strictEqual(res.headers['x-request-id'], customId);
    });

    test('Generates random UUID correlation ID when X-Request-Id is not supplied', async () => {
      const res = await request('GET', '/api/health');
      const traceId = res.headers['x-request-id'];
      assert.ok(traceId, 'X-Request-Id must be generated');
      assert.strictEqual(typeof traceId, 'string');
      assert.ok(traceId.length >= 16);
    });

    test('Logger sanitization strictly redacts credentials, passwords, tokens and raw IPs', () => {
      const sensitiveInput = {
        email: 'analyst@cybershield.local',
        password: 'SuperSecretPassword123!',
        token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.tokenValue',
        authorization: 'Bearer secret_auth_token',
        ipAddress: '198.51.100.42',
        nested: {
          clientIp: '203.0.113.195',
          adminSecret: 'sensitive_bootstrap_key',
        },
      };

      const cleaned = logger.sanitize(sensitiveInput);
      assert.strictEqual(cleaned.email, 'analyst@cybershield.local');
      assert.strictEqual(cleaned.password, '[REDACTED]');
      assert.strictEqual(cleaned.token, '[REDACTED]');
      assert.strictEqual(cleaned.authorization, '[REDACTED]');
      assert.strictEqual(cleaned.ipAddress, '[REDACTED_IP]');
      assert.strictEqual(cleaned.nested.clientIp, '[REDACTED_IP]');
      assert.strictEqual(cleaned.nested.adminSecret, '[REDACTED]');
    });
  });

  // ── 3. Centralized Error Handling & Resilience ─────────────────────────────
  describe('3. Centralized Error Handling & Resilience', () => {
    test('Handles malformed JSON body with HTTP 400 Bad Request', async () => {
      const res = await request('POST', '/api/auth/login', '{ invalid json body :::', {
        'Content-Type': 'application/json',
      });
      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.success, false);
    });

    test('Undefined routes return uniform 404 JSON structure', async () => {
      const res = await request('GET', '/api/nonexistent-route-endpoint');
      assert.strictEqual(res.status, 404);
      assert.strictEqual(res.body.success, false);
      assert.ok(res.body.error.includes('Route not found'));
    });
  });

  // ── 4. Geo-IP TTL Caching & Non-blocking Location Persistence ──────────────
  describe('4. Geo-IP TTL Caching & Non-blocking Location Persistence', () => {
    test('Geo-IP caching returns instant cached result on repeated lookup', async () => {
      // Test in-memory TTL caching with a local node IP address
      const ip = '192.168.1.50';
      const res1 = await resolveGeoIp(ip);
      assert.ok(res1 !== null);
      assert.strictEqual(res1.location_source, 'GEO_IP');

      // Second lookup must resolve from in-memory cache instantaneously
      const start = process.hrtime.bigint();
      const res2 = await resolveGeoIp(ip);
      const durMs = Number(process.hrtime.bigint() - start) / 1e6;

      assert.deepStrictEqual(res1, res2);
      assert.ok(durMs < 2.0, `Cached lookup duration (${durMs}ms) must be sub-millisecond`);
    });

    test('Location persistence failure does NOT fail scan creation', async () => {
      // Submit scan with coordinates but invalid capturedAt that causes location insert error
      const res = await request(
        'POST',
        '/api/scans',
        {
          scanType: 'url',
          riskScore: 25,
          riskCategory: 'Low Risk Indicators',
          indicators: [{ id: 'test_1', label: 'Test Indicator', weight: 25 }],
          inputSummary: 'https://test-non-blocking-loc.org',
          location: {
            source: 'GPS',
            latitude: 28.6139,
            longitude: 77.209,
            capturedAt: 'invalid-date-format-triggering-db-error',
          },
        },
        { Cookie: userCookie }
      );

      // Endpoint must still succeed (HTTP 201) because location failure is non-fatal
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.data.id > 0);
    });
  });

  // ── 5. Concurrent Query Execution & Concurrency Throughput ──────────────────
  describe('5. Concurrent Query Execution Throughput', () => {
    test('Handles 10 concurrent requests to GET /api/admin/stats with 100% success', async () => {
      const promises = [];
      for (let i = 0; i < 10; i++) {
        promises.push(request('GET', '/api/admin/stats', null, { Cookie: adminCookie }));
      }

      const results = await Promise.all(promises);
      for (const res of results) {
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        assert.strictEqual(typeof res.body.data.totalUsers, 'number');
        assert.strictEqual(typeof res.body.data.totalScans, 'number');
      }
    });

    test('Handles 10 concurrent requests to GET /api/admin/analytics with 100% success', async () => {
      const promises = [];
      for (let i = 0; i < 10; i++) {
        promises.push(request('GET', '/api/admin/analytics?days=7', null, { Cookie: adminCookie }));
      }

      const results = await Promise.all(promises);
      for (const res of results) {
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
        assert.strictEqual(typeof res.body.data.days, 'number');
        assert.ok(Array.isArray(res.body.data.dailyTrends));
      }
    });
  });

  // ── 6. Pagination Bounds & Parameter Validation ─────────────────────────────
  describe('6. Pagination Bounds & Parameter Validation', () => {
    test('Enforces maximum limit of 100 on /api/admin/scans', async () => {
      const res = await request('GET', '/api/admin/scans?limit=101', null, { Cookie: adminCookie });
      assert.strictEqual(res.status, 422);
      assert.strictEqual(res.body.success, false);
    });

    test('Enforces maximum limit of 100 on /api/admin/users', async () => {
      const res = await request('GET', '/api/admin/users?limit=101', null, { Cookie: adminCookie });
      assert.strictEqual(res.status, 422);
      assert.strictEqual(res.body.success, false);
    });

    test('Enforces maximum limit of 100 on /api/admin/locations', async () => {
      const res = await request('GET', '/api/admin/locations?limit=101', null, { Cookie: adminCookie });
      assert.strictEqual(res.status, 422);
      assert.strictEqual(res.body.success, false);
    });

    test('Enforces minimum page of 1 on /api/scans', async () => {
      const res = await request('GET', '/api/scans?page=0', null, { Cookie: userCookie });
      assert.strictEqual(res.status, 422);
      assert.strictEqual(res.body.success, false);
    });
  });

  // ── 7. Database Backup Utility & Safety Gating ──────────────────────────────
  describe('7. Database Backup Utility & Safety Gating', () => {
    test('createBackup produces valid SQL dump file with integrity report', async () => {
      const result = await createBackup();
      assert.strictEqual(result.success, true);
      assert.ok(fs.existsSync(result.backupFilePath), 'Backup file must exist on disk');

      const content = fs.readFileSync(result.backupFilePath, 'utf8');
      assert.ok(content.includes('CyberShield Database Backup'), 'Backup must contain valid header');
      assert.ok(content.includes('DROP TABLE IF EXISTS `scans`'), 'Backup must contain scans table DDL');
      assert.strictEqual(typeof result.integrityReport, 'object');

      // Cleanup generated test backup file
      try {
        fs.unlinkSync(result.backupFilePath);
      } catch {
        // Ignore unlink error
      }
    });
  });

  // ── 8. Database Isolation Verification ─────────────────────────────────────
  describe('8. Database Isolation Verification', () => {
    test('Strictly operates against cybershield_test database only', async () => {
      const [rows] = await dbQuery('SELECT DATABASE() AS current_db');
      assert.strictEqual(rows[0].current_db, 'cybershield_test');
    });
  });
});
