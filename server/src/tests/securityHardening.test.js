/**
 * CyberShield Phase 5.6 — Complete Security Hardening & Production Readiness Tests
 *
 * Test coverage:
 *  1. HTTP Security Headers via Helmet (nosniff, frameguard, csp, hidePoweredBy, referrerPolicy)
 *  2. CORS Security (Allowed origin vs Disallowed origin, credentials flag, preflight)
 *  3. Request Body Size Limits (50 KB cap prevents DoS)
 *  4. Rate Limiting Protection (Dedicated scan limiter, global API limiter, admin bootstrap limiter)
 *  5. Admin Bootstrap Constant-Time Verification & Gating
 *  6. Error Handling & Information Leakage Prevention
 *  7. Database Isolation Verification (Guaranteed cybershield_test usage)
 */

'use strict';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const { resetLimiters } = require('../middleware/rateLimiter');
const { closePool } = require('../db/connection');
const { assertDatabaseIsolated, ensureTestDatabaseReady } = require('./testDbHelper');

// ── Strict Database Isolation Guard ──────────────────────────────────────────
process.env.NODE_ENV = 'test';
process.env.PORT = '0';
process.env.DB_NAME = 'cybershield_test';

assertDatabaseIsolated();

const app = require('../index');

let server;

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

describe('Phase 5.6 — Complete Security Hardening & Production Readiness', () => {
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

  beforeEach(async () => {
    await resetLimiters();
  });

  // ── 1. HTTP Security Headers (Helmet) ──────────────────────────────────────
  describe('1. HTTP Security Headers (Helmet)', () => {
    test('X-Content-Type-Options is set to nosniff', async () => {
      const res = await request('GET', '/api/health');
      assert.strictEqual(res.headers['x-content-type-options'], 'nosniff');
    });

    test('X-Frame-Options is set to SAMEORIGIN (clickjacking protection)', async () => {
      const res = await request('GET', '/api/health');
      assert.strictEqual(res.headers['x-frame-options'], 'SAMEORIGIN');
    });

    test('X-Powered-By header is stripped to conceal Express fingerprint', async () => {
      const res = await request('GET', '/api/health');
      assert.strictEqual(res.headers['x-powered-by'], undefined);
    });

    test('Content-Security-Policy header is configured and allows trusted map providers', async () => {
      const res = await request('GET', '/api/health');
      const csp = res.headers['content-security-policy'];
      assert.ok(csp, 'CSP header must be present');
      assert.ok(csp.includes('tile.openstreetmap.org'), 'CSP must permit OpenStreetMap tiles');
      assert.ok(csp.includes('arcgisonline.com'), 'CSP must permit Esri tiles');
    });

    test('Referrer-Policy header is set to strict-origin-when-cross-origin', async () => {
      const res = await request('GET', '/api/health');
      assert.strictEqual(res.headers['referrer-policy'], 'strict-origin-when-cross-origin');
    });

    test('X-DNS-Prefetch-Control is set to off to prevent DNS information leaks', async () => {
      const res = await request('GET', '/api/health');
      assert.strictEqual(res.headers['x-dns-prefetch-control'], 'off');
    });

    test('X-Download-Options is set to noopen for legacy client safety', async () => {
      const res = await request('GET', '/api/health');
      assert.strictEqual(res.headers['x-download-options'], 'noopen');
    });

    test('Correlation ID: X-Request-Id header is automatically attached to responses', async () => {
      const res = await request('GET', '/api/health');
      assert.ok(res.headers['x-request-id'], 'Response must include X-Request-Id correlation header');
      assert.ok(res.headers['x-request-id'].length > 10, 'Correlation ID must be non-trivial UUID/string');
    });
  });

  // ── 2. CORS Hardening ──────────────────────────────────────────────────────
  describe('2. CORS Hardening', () => {
    test('Allows requests from authorized CLIENT_ORIGIN with credentials: true', async () => {
      const res = await request('GET', '/api/health', null, {
        Origin: 'http://localhost:5173',
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.headers['access-control-allow-origin'], 'http://localhost:5173');
      assert.strictEqual(res.headers['access-control-allow-credentials'], 'true');
    });

    test('Rejects unauthorized origins with HTTP 403 / CORS blocked error', async () => {
      const res = await request('GET', '/api/health', null, {
        Origin: 'https://evil-hacker-site.org',
      });
      assert.strictEqual(res.status, 403);
      assert.ok(res.body.error.includes('CORS blocked'));
    });

    test('Handles preflight OPTIONS request with permitted methods and headers', async () => {
      const res = await request('OPTIONS', '/api/scans', null, {
        'Origin': 'http://localhost:5173',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type, X-Test-Rate-Limit',
      });
      assert.ok([200, 204].includes(res.status));
      assert.strictEqual(res.headers['access-control-allow-origin'], 'http://localhost:5173');
      assert.ok(res.headers['access-control-allow-methods'].includes('POST'));
    });

    test('Supports requests without Origin header (curl, mobile, health monitors)', async () => {
      const res = await request('GET', '/api/health');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
    });
  });

  // ── 3. Request Body Size Limits (DoS Protection) ───────────────────────────
  describe('3. Request Body Limits (DoS Protection)', () => {
    test('Rejects oversized request payload (> 50 KB) with HTTP 413 Payload Too Large', async () => {
      // Generate a string payload slightly larger than 50 KB (55 KB)
      const oversizedPayload = {
        scanType: 'url',
        riskScore: 10,
        riskCategory: 'Low Risk Indicators',
        indicators: [],
        inputSummary: 'A'.repeat(55 * 1024),
      };

      const res = await request('POST', '/api/scans', oversizedPayload);
      assert.strictEqual(res.status, 413);
      assert.strictEqual(res.body.success, false);
    });

    test('Malformed JSON request body returns clean HTTP 400 Bad Request', async () => {
      const res = await request('POST', '/api/scans', '{"brokenJson": true,');
      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.success, false);
    });
  });

  // ── 4. Rate Limiting Protection ────────────────────────────────────────────
  describe('4. Rate Limiting Protection', () => {
    test('Enforces dedicated scan rate limit when threshold is exceeded', async () => {
      // scanLimiter allows max 30 per minute
      // Send 31 requests with header triggering scan rate-limit test
      let lastStatus = 200;
      for (let i = 0; i < 32; i++) {
        const res = await request(
          'POST',
          '/api/scans',
          {
            scanType: 'url',
            riskScore: 20,
            riskCategory: 'Low Risk Indicators',
            indicators: [],
          },
          { 'X-Test-Rate-Limit': 'scan' }
        );
        lastStatus = res.status;
        if (res.status === 429) {
          assert.strictEqual(res.body.success, false);
          assert.ok(res.body.error.includes('rate limit'));
          break;
        }
      }
      assert.strictEqual(lastStatus, 429, '32nd scan request must trigger 429 rate limit');
    });

    test('Enforces admin bootstrap rate limit', async () => {
      process.env.ADMIN_BOOTSTRAP_SECRET = 'temporary_test_secret_for_hardening_123';
      let triggered = false;

      // bootstrapLimiter allows max 5 requests per 15 min
      for (let i = 0; i < 7; i++) {
        const res = await request('POST', '/api/auth/admin-bootstrap', {
          bootstrapSecret: 'wrong_secret',
          email: 'test@example.com',
        });
        if (res.status === 429) {
          triggered = true;
          assert.ok(res.body.error.toLowerCase().includes('rate limit'));
          break;
        }
      }
      delete process.env.ADMIN_BOOTSTRAP_SECRET;
      assert.ok(triggered, 'Admin bootstrap must enforce rate limit after 5 attempts');
    });

    test('Global API rate limiter returns RateLimit headers on requests', async () => {
      const res = await request('GET', '/api/health', null, {
        'X-Test-Rate-Limit': 'api',
      });
      assert.strictEqual(res.status, 200);
      assert.ok(res.headers['ratelimit-limit'], 'RateLimit-Limit header must be present');
      assert.ok(res.headers['ratelimit-remaining'], 'RateLimit-Remaining header must be present');
    });
  });

  // ── 5. Admin Bootstrap Constant-Time & Input Validation ────────────────────
  describe('5. Admin Bootstrap Constant-Time & Input Validation', () => {
    test('Rejects missing or non-string bootstrapSecret with HTTP 403', async () => {
      process.env.ADMIN_BOOTSTRAP_SECRET = 'active_secret_minimum_32_characters_long';

      const res1 = await request('POST', '/api/auth/admin-bootstrap', {
        email: 'user@example.com',
      });
      assert.strictEqual(res1.status, 403);
      assert.strictEqual(res1.body.error, 'Invalid bootstrap secret.');

      const res2 = await request('POST', '/api/auth/admin-bootstrap', {
        bootstrapSecret: 12345678,
        email: 'user@example.com',
      });
      assert.strictEqual(res2.status, 403);
      assert.strictEqual(res2.body.error, 'Invalid bootstrap secret.');

      delete process.env.ADMIN_BOOTSTRAP_SECRET;
    });

    test('Returns 410 Gone when ADMIN_BOOTSTRAP_SECRET is unset or blank', async () => {
      delete process.env.ADMIN_BOOTSTRAP_SECRET;
      const res = await request('POST', '/api/auth/admin-bootstrap', {
        bootstrapSecret: 'any_secret',
        email: 'user@example.com',
      });
      assert.strictEqual(res.status, 410);
      assert.ok(res.body.error.includes('disabled'));
    });

    test('Constant-time comparison: rejects mismatched secret of equal length with 403', async () => {
      process.env.ADMIN_BOOTSTRAP_SECRET = 'exact_secret_minimum_32_characters_long_123';
      const res = await request('POST', '/api/auth/admin-bootstrap', {
        bootstrapSecret: 'wrong_secret_minimum_32_characters_long_123',
        email: 'user@example.com',
      });
      assert.strictEqual(res.status, 403);
      assert.strictEqual(res.body.error, 'Invalid bootstrap secret.');
      delete process.env.ADMIN_BOOTSTRAP_SECRET;
    });
  });

  // ── 6. Error Masking & Environment Validation ──────────────────────────────
  describe('6. Error Masking & Environment Validation', () => {
    test('validateEnv accepts valid COOKIE_SECURE="true" and rejects invalid values', () => {
      const { validateEnv } = app;
      const validRes = validateEnv({
        JWT_SECRET: 'a'.repeat(64),
        DB_HOST: 'localhost',
        DB_USER: 'cybershield_app',
        DB_NAME: 'cybershield_test',
        COOKIE_SECURE: 'true',
      });
      assert.strictEqual(validRes.valid, true);

      const invalidRes = validateEnv({
        JWT_SECRET: 'a'.repeat(64),
        DB_HOST: 'localhost',
        DB_USER: 'cybershield_app',
        DB_NAME: 'cybershield_test',
        COOKIE_SECURE: 'invalid_boolean',
      });
      assert.strictEqual(invalidRes.valid, false);
      assert.ok(invalidRes.errors.some((e) => e.includes('COOKIE_SECURE')));
    });

    test('validateEnv validates COOKIE_SAMESITE options (strict, lax, none)', () => {
      const { validateEnv } = app;
      const base = {
        JWT_SECRET: 'a'.repeat(64),
        DB_HOST: 'localhost',
        DB_USER: 'cybershield_app',
        DB_NAME: 'cybershield_test',
      };
      assert.strictEqual(validateEnv({ ...base, COOKIE_SAMESITE: 'strict' }).valid, true);
      assert.strictEqual(validateEnv({ ...base, COOKIE_SAMESITE: 'lax' }).valid, true);
      assert.strictEqual(
        validateEnv({ ...base, COOKIE_SAMESITE: 'none', COOKIE_SECURE: 'true' }).valid,
        true
      );
      assert.strictEqual(
        validateEnv({ ...base, COOKIE_SAMESITE: 'none', COOKIE_SECURE: 'false' }).valid,
        false
      );

      const invalid = validateEnv({ ...base, COOKIE_SAMESITE: 'invalid_policy' });
      assert.strictEqual(invalid.valid, false);
      assert.ok(invalid.errors.some((e) => e.includes('COOKIE_SAMESITE')));
    });

    test('validateEnv validates DB_SSL and DB_SSL_REJECT_UNAUTHORIZED boolean flags', () => {
      const { validateEnv } = app;
      const base = {
        JWT_SECRET: 'a'.repeat(64),
        DB_HOST: 'localhost',
        DB_USER: 'cybershield_app',
        DB_NAME: 'cybershield_test',
      };
      assert.strictEqual(
        validateEnv({ ...base, DB_SSL: 'true', DB_SSL_REJECT_UNAUTHORIZED: 'true' }).valid,
        true
      );
      const invalid = validateEnv({ ...base, DB_SSL: 'yes' });
      assert.strictEqual(invalid.valid, false);
      assert.ok(invalid.errors.some((e) => e.includes('DB_SSL')));
    });

    test('404 route returns consistent sanitized JSON structure', async () => {
      const res = await request('GET', '/api/non-existent-endpoint-xyz');
      assert.strictEqual(res.status, 404);
      assert.strictEqual(res.body.success, false);
      assert.ok(res.body.error.includes('Route not found'));
    });

    test('Database error details and queries are masked from 500 error responses', async () => {
      const { errorHandler } = require('../middleware/errorHandler');
      const mockReq = { path: '/test-error', method: 'GET' };
      let capturedStatus = 0;
      let capturedJson = null;
      const mockRes = {
        status: (code) => {
          capturedStatus = code;
          return mockRes;
        },
        json: (data) => {
          capturedJson = data;
          return mockRes;
        },
      };

      const mockDbErr = new Error('Table users has invalid column sensitive_token');
      mockDbErr.code = 'ER_BAD_FIELD_ERROR';
      mockDbErr.sql = 'SELECT sensitive_token FROM users WHERE id = 1';

      errorHandler(mockDbErr, mockReq, mockRes, () => {});
      assert.strictEqual(capturedStatus, 500);
      assert.strictEqual(capturedJson.success, false);
      assert.ok(
        !JSON.stringify(capturedJson).includes('sensitive_token'),
        'Internal schema/query must be masked from client error response'
      );
    });
  });

  // ── 7. Database Isolation Verification ─────────────────────────────────────
  describe('7. Database Isolation Verification', () => {
    test('Ensures tests are strictly executing against cybershield_test', () => {
      assertDatabaseIsolated();
      assert.strictEqual(process.env.DB_NAME, 'cybershield_test');
      assert.strictEqual(process.env.NODE_ENV, 'test');
    });
  });
});
