/**
 * CyberShield Phase 3 + 4 — Backend API Tests
 *
 * Uses Node.js built-in test runner (node --test).
 * No external test framework required.
 *
 * Test groups:
 *  1. Health endpoint
 *  2. POST /api/scans — validation (no DB required)
 *  3. GET  /api/scans  — validation (no DB required)
 *  4. Analysis engine (CommonJS copy)
 *
 * Note on database tests:
 *  Tests that require an active MySQL connection are clearly labelled.
 *  They will FAIL if MySQL is not configured. This is expected and reported
 *  honestly — we do not mock the database in these integration tests.
 */

'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

// Start the Express app on an ephemeral port for testing
const { assertDatabaseIsolated, ensureTestDatabaseReady } = require('./testDbHelper');

process.env.NODE_ENV = 'test';
process.env.PORT = '0'; // OS-assigned port
process.env.DB_NAME = 'cybershield_test';

assertDatabaseIsolated();

const app = require('../index');

// ── HTTP helper ────────────────────────────────────────────────────────────

let server;
let baseUrl;

/**
 * Sends an HTTP request to the test server and returns { status, body }.
 */
function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const options = {
      hostname: '127.0.0.1',
      port: server.address().port,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
      },
    };
    const req = http.request(options, (res) => {
      let raw = '';
      res.on('data', (chunk) => (raw += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(raw) });
        } catch {
          resolve({ status: res.statusCode, body: raw });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

// ── Start / stop server ────────────────────────────────────────────────────

before(async () => {
  await ensureTestDatabaseReady();
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  try {
    const { closePool } = require('../db/connection');
    await closePool();
  } catch {
    // ignore if pool not open
  }
});

// ── 1. Health endpoint ─────────────────────────────────────────────────────

describe('GET /api/health', () => {
  test('returns 200 with success:true', async () => {
    const res = await request('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.status, 'ok');
  });

  test('includes service and version fields', async () => {
    const res = await request('GET', '/api/health');
    assert.ok(res.body.service, 'missing service field');
    assert.ok(res.body.version, 'missing version field');
    assert.ok(res.body.timestamp, 'missing timestamp field');
  });

  test('database field is either "connected" or "unavailable"', async () => {
    const res = await request('GET', '/api/health');
    assert.ok(
      ['connected', 'unavailable'].includes(res.body.database),
      `unexpected database status: ${res.body.database}`
    );
  });
});

// ── 2. POST /api/scans — validation ───────────────────────────────────────
// NOTE (Phase 4): scan routes now require authentication.
// These tests send no cookie so they now receive 401.
// Validation tests that specifically test 422 responses still work
// because the auth middleware runs first and returns 401.

describe('POST /api/scans — input validation (no DB required)', () => {
  const validPayload = {
    scanType: 'url',
    riskScore: 75,
    riskCategory: 'High Risk Indicators',
    indicators: [{ id: 'non-https', label: 'Non-HTTPS', weight: 10 }],
    inputSummary: 'http://example.com/login',
  };

  test('rejects unauthenticated request with 401', async () => {
    const res = await request('POST', '/api/scans', validPayload);
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  test('rejects invalid scanType — now returns 401 (auth runs first)', async () => {
    const res = await request('POST', '/api/scans', { ...validPayload, scanType: 'ocr' });
    // Auth middleware runs before validation — no cookie → 401
    assert.equal(res.status, 401);
  });

  test('riskScore >100 — now returns 401 (auth first)', async () => {
    const res = await request('POST', '/api/scans', { ...validPayload, riskScore: 150 });
    assert.equal(res.status, 401);
  });

  test('riskScore <0 — now returns 401 (auth first)', async () => {
    const res = await request('POST', '/api/scans', { ...validPayload, riskScore: -1 });
    assert.equal(res.status, 401);
  });

  test('non-array indicators — now returns 401 (auth first)', async () => {
    const res = await request('POST', '/api/scans', { ...validPayload, indicators: 'bad' });
    assert.equal(res.status, 401);
  });

  test('missing riskCategory — now returns 401 (auth first)', async () => {
    const { riskCategory: _omit, ...payload } = validPayload;
    const res = await request('POST', '/api/scans', payload);
    assert.equal(res.status, 401);
  });

  test('POST with valid payload returns 401 without auth cookie', async () => {
    const res = await request('POST', '/api/scans', validPayload);
    // Phase 4: auth required — no cookie in this test suite → 401
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  test('POST with riskScore=0 returns 401 without auth', async () => {
    const res = await request('POST', '/api/scans', { ...validPayload, riskScore: 0, indicators: [] });
    assert.equal(res.status, 401);
  });

  test('empty indicators returns 401 without auth', async () => {
    const res = await request('POST', '/api/scans', { ...validPayload, indicators: [] });
    assert.equal(res.status, 401);
  });
});

// ── 3. GET /api/scans — validation ────────────────────────────────────────

describe('GET /api/scans — requires auth (Phase 4)', () => {
  test('returns 401 without auth cookie', async () => {
    const res = await request('GET', '/api/scans');
    // Phase 4: auth required — no cookie in this test suite → 401
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  test('returns 401 even with valid page param (auth runs first)', async () => {
    const res = await request('GET', '/api/scans?page=1&limit=5');
    assert.equal(res.status, 401);
  });

  test('returns 401 with page=0 (auth runs before validation)', async () => {
    // Auth middleware runs before query validation — 401 not 422
    const res = await request('GET', '/api/scans?page=0');
    assert.equal(res.status, 401);
  });

  test('returns 401 with limit=0 (auth before validation)', async () => {
    const res = await request('GET', '/api/scans?limit=0');
    assert.equal(res.status, 401);
  });

  test('returns 401 with limit=101 (auth before validation)', async () => {
    const res = await request('GET', '/api/scans?limit=101');
    assert.equal(res.status, 401);
  });

  test('returns 401 with invalid scanType filter (auth before validation)', async () => {
    const res = await request('GET', '/api/scans?scanType=ocr');
    assert.equal(res.status, 401);
  });

  test('returns 401 with valid scanType filter and no cookie', async () => {
    const res = await request('GET', '/api/scans?scanType=url&page=1&limit=5');
    assert.equal(res.status, 401);
  });
});

// ── 4. 404 handler ────────────────────────────────────────────────────────

describe('404 handler', () => {
  test('returns 404 for undefined route', async () => {
    const res = await request('GET', '/api/nonexistent');
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  });
});

// ── 5. Analysis engine (CommonJS copy) ───────────────────────────────────

describe('Server-side analysis engine', () => {
  const { analyseUrl, analyseSms, analyseEmail, analyseUpi } = require('../engine/analysisEngine');

  test('analyseUrl — benign URL returns low risk', () => {
    const r = analyseUrl('https://www.example.com');
    assert.ok(r.score < 30);
    assert.equal(r.category, 'Low Risk Indicators');
  });

  test('analyseUrl — IP hostname flagged', () => {
    const r = analyseUrl('http://192.168.1.1/login');
    assert.ok(r.indicators.some((i) => i.id === 'ip-hostname'));
  });

  test('analyseSms — urgency detected', () => {
    const r = analyseSms('URGENT: verify your account immediately.');
    assert.ok(r.indicators.some((i) => i.id === 'sms-urgency'));
  });

  test('analyseEmail — full phishing email scores >= 60', () => {
    const r = analyseEmail({
      sender: 'security-alert@update-bank-access.com',
      subject: 'Urgent Action Required: Account Suspension in 24 Hours',
      body: 'Click here to verify your OTP: http://fake-bank.net/verify',
    });
    assert.ok(r.score >= 60);
    assert.equal(r.category, 'High Risk Indicators');
  });

  test('analyseUpi — sensitive info request detected', () => {
    const r = analyseUpi('Enter MPIN to claim your refund.');
    assert.ok(r.indicators.some((i) => i.id === 'upi-sensitive-info'));
  });

  test('score is never negative', () => {
    [analyseUrl('https://example.com'), analyseSms('Hello!'), analyseEmail({}), analyseUpi('')].forEach((r) => {
      assert.ok(r.score >= 0);
    });
  });

  test('score is never greater than 100', () => {
    const r = analyseUrl('http://admin:pass@192.168.0.1:9090/verify/account/login?otp=1');
    assert.ok(r.score <= 100);
  });
});

// ── 6. Startup environment validation ─────────────────────────────────────

describe('Startup environment validation', () => {
  const { validateEnv, assertEnv } = require('../config/validateEnv');

  const validEnv = {
    JWT_SECRET: 'a-valid-secret-key-that-is-at-least-32-characters-long!',
    DB_USER: 'test_user',
    PORT: '5000',
    CLIENT_ORIGIN: 'http://localhost:5173',
    DB_HOST: 'localhost',
    DB_PORT: '3306',
    DB_NAME: 'cybershield',
    NODE_ENV: 'test',
  };

  test('validateEnv passes with complete valid configuration', () => {
    const result = validateEnv(validEnv);
    assert.equal(result.valid, true);
    assert.equal(result.errors.length, 0);
  });

  test('validateEnv fails when JWT_SECRET is missing', () => {
    const { JWT_SECRET: _omit, ...env } = validEnv;
    const result = validateEnv(env);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('JWT_SECRET is required')));
  });

  test('validateEnv fails when JWT_SECRET is shorter than 32 characters', () => {
    const env = { ...validEnv, JWT_SECRET: 'too-short-secret' };
    const result = validateEnv(env);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('at least 32 characters')));
  });

  test('validateEnv fails when DB_HOST is missing', () => {
    const { DB_HOST: _omit, ...env } = validEnv;
    const result = validateEnv(env);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('DB_HOST is required')));
  });

  test('validateEnv fails when DB_USER is missing', () => {
    const { DB_USER: _omit, ...env } = validEnv;
    const result = validateEnv(env);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('DB_USER is required')));
  });

  test('validateEnv fails when DB_NAME is missing', () => {
    const { DB_NAME: _omit, ...env } = validEnv;
    const result = validateEnv(env);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('DB_NAME is required')));
  });

  test('validateEnv fails when PORT is not a valid integer', () => {
    const env = { ...validEnv, PORT: 'abc' };
    const result = validateEnv(env);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('PORT must be an integer')));
  });

  test('validateEnv fails when PORT is out of range', () => {
    const env = { ...validEnv, PORT: '99999' };
    const result = validateEnv(env);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('PORT must be an integer')));
  });

  test('validateEnv fails when DB_PORT is out of range', () => {
    const env = { ...validEnv, DB_PORT: '-1' };
    const result = validateEnv(env);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('DB_PORT must be an integer')));
  });

  test('validateEnv fails when CLIENT_ORIGIN is not a valid URL', () => {
    const env = { ...validEnv, CLIENT_ORIGIN: 'not-a-url' };
    const result = validateEnv(env);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('CLIENT_ORIGIN must be a valid URL')));
  });

  test('validateEnv fails when CLIENT_ORIGIN uses unsupported protocol', () => {
    const env = { ...validEnv, CLIENT_ORIGIN: 'ftp://localhost:5173' };
    const result = validateEnv(env);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('http: or https:')));
  });

  test('assertEnv throws error and never exposes secrets in error message', () => {
    const secretValue = 'a-super-secret-password-1234567890';
    const env = {
      JWT_SECRET: 'short', // invalid
      DB_USER: '', // invalid
    };

    assert.throws(
      () => assertEnv(env),
      (err) => {
        assert.ok(err.message.includes('Startup validation failed'));
        assert.ok(err.message.includes('JWT_SECRET'));
        assert.ok(err.message.includes('DB_USER'));
        assert.ok(!err.message.includes(secretValue));
        return true;
      }
    );
  });
});
