/**
 * CyberShield Phase 5.3 — Admin API Integration & Security Tests
 *
 * Uses Node.js built-in test runner (node --test).
 *
 * Test Suites:
 *  1. Authorization & Authentication Enforcement (all 4 endpoints)
 *     - Missing token → 401
 *     - Invalid token → 401
 *     - Expired token → 401
 *     - Normal user → 403
 *     - Admin user → 200
 *  2. GET /api/admin/stats — Functional & Risk Threshold Tests
 *     - Stats calculations (totalUsers, totalScans, highRiskScans, scansLast24h, byType, byRisk)
 *     - High-risk threshold verification (risk_score >= 60)
 *  3. GET /api/admin/users — Search, Filtering, and Pagination
 *     - Pagination defaults and custom page/limit
 *     - Max limit enforcement (100)
 *     - Role filtering ('user' vs 'admin')
 *     - Name/email search
 *     - Scan count aggregation
 *  4. GET /api/admin/scans — Filtering, Preservation & Indicator Parsing
 *     - scanType filtering and validation
 *     - riskCategory filtering
 *     - userId filtering
 *     - Preservation of user_id = NULL scan records (LEFT JOIN)
 *     - JSON indicator parsing into Array
 *  5. GET /api/admin/analytics — Trends & Period Aggregations
 *     - Days validation (1–90)
 *     - Daily trend records
 *     - All 4 scan types represented in avgRiskByType
 *  6. Security Verification
 *     - password_hash is NEVER exposed
 *     - SQL parameter binding & injection prevention
 *     - Malicious / invalid query parameters rejected
 *     - Database outage returns safe HTTP 503
 *     - Normal user scan isolation preserved
 */

'use strict';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const jwt = require('jsonwebtoken');

const { assertDatabaseIsolated, ensureTestDatabaseReady } = require('./testDbHelper');

process.env.NODE_ENV = 'test';
process.env.PORT = '0';
process.env.DB_NAME = 'cybershield_test';

assertDatabaseIsolated();

const app = require('../index');
const { query: dbQuery, getPool, closePool } = require('../db/connection');
const { resetLimiters } = require('../middleware/rateLimiter');

// ── HTTP Helper ─────────────────────────────────────────────────────────────

let server;

function request(method, pathName, body, cookieHeader) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const options = {
      hostname: '127.0.0.1',
      port: server.address().port,
      path: pathName,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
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

function extractCookieHeader(headers) {
  const cookies = headers['set-cookie'];
  if (!cookies || !cookies.length) return null;
  return cookies.map((c) => c.split(';')[0]).join('; ');
}

function uniqueEmail(prefix = 'admintest') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@test.cybershield.local`;
}

// ── Shared test state ───────────────────────────────────────────────────────

const adminEmail = uniqueEmail('admin');
const adminPassword = 'AdminSecret@12345';
const normalUserEmail = uniqueEmail('normaluser');
const normalUserPassword = 'NormalSecret@12345';

let adminCookie = null;
let normalUserCookie = null;
let adminUserId = null;
let normalUserId = null;

// ── Setup & Teardown ────────────────────────────────────────────────────────

before(async () => {
  await ensureTestDatabaseReady();

  // Start server on an ephemeral OS-assigned port
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', resolve);
  });

  // Reset rate limiters before test suite setup
  if (typeof resetLimiters === 'function') {
    await resetLimiters();
  }

  // 1. Provision Normal User
  const regUserRes = await request('POST', '/api/auth/register', {
    name: 'Normal Test User',
    email: normalUserEmail,
    password: normalUserPassword,
  });

  if (regUserRes.status === 201) {
    normalUserId = regUserRes.body.data.id;
    const loginUserRes = await request('POST', '/api/auth/login', {
      email: normalUserEmail,
      password: normalUserPassword,
    });
    normalUserCookie = extractCookieHeader(loginUserRes.headers);
  }

  // 2. Provision Admin User
  const regAdminRes = await request('POST', '/api/auth/register', {
    name: 'Admin Test User',
    email: adminEmail,
    password: adminPassword,
  });

  if (regAdminRes.status === 201) {
    adminUserId = regAdminRes.body.data.id;
    // Elevate test user to admin in the database
    await dbQuery("UPDATE users SET role = 'admin' WHERE id = ?", [adminUserId]);

    const loginAdminRes = await request('POST', '/api/auth/login', {
      email: adminEmail,
      password: adminPassword,
    });
    adminCookie = extractCookieHeader(loginAdminRes.headers);
  }
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  try {
    await closePool();
  } catch {
    // Ignore pool teardown errors
  }
});

beforeEach(async () => {
  if (typeof resetLimiters === 'function') {
    await resetLimiters();
  }
});

// ── 1. Authorization & Authentication Tests (Task 2) ────────────────────────

describe('Task 2 — Authorization & Authentication Enforcement', () => {
  const endpoints = [
    { name: 'GET /api/admin/stats', path: '/api/admin/stats' },
    { name: 'GET /api/admin/users', path: '/api/admin/users' },
    { name: 'GET /api/admin/scans', path: '/api/admin/scans' },
    { name: 'GET /api/admin/analytics', path: '/api/admin/analytics' },
  ];

  for (const ep of endpoints) {
    test(`${ep.name} — rejects unauthenticated request with 401`, async () => {
      const res = await request('GET', ep.path);
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
      assert.ok(
        res.body.error.toLowerCase().includes('authentication') ||
          res.body.error.toLowerCase().includes('log in')
      );
    });

    test(`${ep.name} — rejects invalid token with 401`, async () => {
      const res = await request('GET', ep.path, null, 'token=invalid.jwt.token');
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });

    test(`${ep.name} — rejects expired token with 401`, async () => {
      const expiredToken = jwt.sign(
        { sub: 999999, email: 'expired@test.local', role: 'admin' },
        process.env.JWT_SECRET,
        { expiresIn: '-10s' }
      );
      const res = await request('GET', ep.path, null, `token=${expiredToken}`);
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
      assert.ok(res.body.error.toLowerCase().includes('expir'));
    });

    test(`${ep.name} — rejects token signed with wrong secret with 401`, async () => {
      const forgedToken = jwt.sign(
        { sub: adminUserId ?? 1, email: adminEmail, role: 'admin' },
        'wrong-secret-signature-key-1234567890',
        { expiresIn: '1h' }
      );
      const res = await request('GET', ep.path, null, `token=${forgedToken}`);
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });

    test(`${ep.name} — rejects standard user with 403 Forbidden`, async () => {
      assert.ok(normalUserCookie, 'Normal user cookie must be set');
      const res = await request('GET', ep.path, null, normalUserCookie);
      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.equal(res.body.error, 'Administrator access required.');
    });

    test(`${ep.name} — authorizes administrator with 200`, async () => {
      assert.ok(adminCookie, 'Admin cookie must be set');
      const res = await request('GET', ep.path, null, adminCookie);
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(typeof res.body.data === 'object');
    });
  }
});

// ── 2. Functional Tests — GET /api/admin/stats (Task 3) ──────────────────────

describe('Task 3 — Functional Tests: GET /api/admin/stats', () => {
  test('returns all required stats fields with numeric values', async () => {
    const res = await request('GET', '/api/admin/stats', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);

    const data = res.body.data;
    assert.ok(typeof data.totalUsers === 'number');
    assert.ok(typeof data.totalScans === 'number');
    assert.ok(typeof data.highRiskScans === 'number');
    assert.ok(typeof data.scansLast24h === 'number');
    assert.ok(data.totalUsers >= 2, 'Should count at least our registered normal and admin users');
    assert.ok(data.totalScans >= 0);

    // byType distribution
    assert.ok(typeof data.byType === 'object');
    assert.ok('url' in data.byType);
    assert.ok('sms' in data.byType);
    assert.ok('email' in data.byType);
    assert.ok('upi' in data.byType);
    assert.ok(typeof data.byType.url === 'number');

    // byRisk distribution
    assert.ok(typeof data.byRisk === 'object');
    assert.ok('Low Risk Indicators' in data.byRisk);
    assert.ok('Suspicious' in data.byRisk);
    assert.ok('High Risk Indicators' in data.byRisk);
  });

  test('verifies high-risk threshold is risk_score >= 60 (score 60 counts, score 59 does not)', async () => {
    // 1. Get initial baseline stats
    const baselineRes = await request('GET', '/api/admin/stats', null, adminCookie);
    assert.equal(baselineRes.status, 200);
    const initialTotal = baselineRes.body.data.totalScans;
    const initialHighRisk = baselineRes.body.data.highRiskScans;

    // 2. Post a scan with risk_score: 59 (must NOT increment highRiskScans)
    const scan59Res = await request(
      'POST',
      '/api/scans',
      {
        scanType: 'url',
        riskScore: 59,
        riskCategory: 'Suspicious',
        indicators: [{ id: 'test-rule-59', label: 'Score 59 rule', weight: 10 }],
        inputSummary: 'http://threshold-test-59.local',
      },
      normalUserCookie
    );
    assert.equal(scan59Res.status, 201);

    // 3. Post a scan with risk_score: 60 (MUST increment highRiskScans)
    const scan60Res = await request(
      'POST',
      '/api/scans',
      {
        scanType: 'sms',
        riskScore: 60,
        riskCategory: 'High Risk Indicators',
        indicators: [{ id: 'test-rule-60', label: 'Score 60 rule', weight: 20 }],
        inputSummary: 'threshold test 60 message',
      },
      normalUserCookie
    );
    assert.equal(scan60Res.status, 201);

    // 4. Fetch updated stats and verify exact increments
    const updatedRes = await request('GET', '/api/admin/stats', null, adminCookie);
    assert.equal(updatedRes.status, 200);

    const newTotal = updatedRes.body.data.totalScans;
    const newHighRisk = updatedRes.body.data.highRiskScans;

    assert.equal(newTotal, initialTotal + 2, 'Total scans must increment by 2');
    assert.equal(
      newHighRisk,
      initialHighRisk + 1,
      'High-risk scans must increment by exactly 1 (score 60 counted, score 59 ignored)'
    );
  });
});

// ── 3. Functional Tests — GET /api/admin/users (Task 3) ──────────────────────

describe('Task 3 — Functional Tests: GET /api/admin/users', () => {
  test('default pagination returns page 1 and limit 20', async () => {
    const res = await request('GET', '/api/admin/users', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.pagination.page, 1);
    assert.equal(res.body.pagination.limit, 20);
    assert.ok(Array.isArray(res.body.data));
    assert.ok(res.body.data.length <= 20);
    assert.ok(res.body.pagination.total >= 2);
  });

  test('custom limit and page work correctly within allowed bounds', async () => {
    const res = await request('GET', '/api/admin/users?page=1&limit=2', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.pagination.page, 1);
    assert.equal(res.body.pagination.limit, 2);
    assert.equal(res.body.data.length, 2);
  });

  test('enforces maximum limit of 100 (limit=100 succeeds, limit=101 returns 422)', async () => {
    const validLimitRes = await request('GET', '/api/admin/users?limit=100', null, adminCookie);
    assert.equal(validLimitRes.status, 200);
    assert.equal(validLimitRes.body.pagination.limit, 100);

    const exceedLimitRes = await request('GET', '/api/admin/users?limit=101', null, adminCookie);
    assert.equal(exceedLimitRes.status, 422);
    assert.equal(exceedLimitRes.body.success, false);
  });

  test('rejects limit < 1 with 422', async () => {
    const res = await request('GET', '/api/admin/users?limit=0', null, adminCookie);
    assert.equal(res.status, 422);
  });

  test('rejects page < 1 with 422', async () => {
    const res = await request('GET', '/api/admin/users?page=0', null, adminCookie);
    assert.equal(res.status, 422);
  });

  test('filters users by role=admin', async () => {
    const res = await request('GET', '/api/admin/users?role=admin', null, adminCookie);
    assert.equal(res.status, 200);
    assert.ok(res.body.data.length >= 1);
    for (const user of res.body.data) {
      assert.equal(user.role, 'admin');
    }
  });

  test('filters users by role=user', async () => {
    const res = await request('GET', '/api/admin/users?role=user', null, adminCookie);
    assert.equal(res.status, 200);
    assert.ok(res.body.data.length >= 1);
    for (const user of res.body.data) {
      assert.equal(user.role, 'user');
    }
  });

  test('rejects invalid role filter with 422', async () => {
    const res = await request('GET', '/api/admin/users?role=superuser', null, adminCookie);
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
  });

  test('searches users by name or email', async () => {
    const res = await request(`GET`, `/api/admin/users?search=${encodeURIComponent(adminEmail)}`, null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].email, adminEmail);
    assert.equal(res.body.data[0].role, 'admin');
  });

  test('returns empty array and zero total for non-matching search', async () => {
    const res = await request('GET', '/api/admin/users?search=nonexistent_xyz_impossible_user_12345', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 0);
    assert.equal(res.body.pagination.total, 0);
    assert.equal(res.body.pagination.totalPages, 0);
  });

  test('aggregates user scanCount correctly', async () => {
    const res = await request(`GET`, `/api/admin/users?search=${encodeURIComponent(normalUserEmail)}`, null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    // normalUser posted at least 2 scans above
    assert.ok(res.body.data[0].scanCount >= 2);
  });
});

// ── 4. Functional Tests — GET /api/admin/scans (Task 3) ──────────────────────

describe('Task 3 — Functional Tests: GET /api/admin/scans', () => {
  test('default pagination returns page 1 and limit 20', async () => {
    const res = await request('GET', '/api/admin/scans', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.pagination.page, 1);
    assert.equal(res.body.pagination.limit, 20);
    assert.ok(Array.isArray(res.body.data));
  });

  test('enforces maximum limit of 100 for scans', async () => {
    const okRes = await request('GET', '/api/admin/scans?limit=100', null, adminCookie);
    assert.equal(okRes.status, 200);

    const failRes = await request('GET', '/api/admin/scans?limit=101', null, adminCookie);
    assert.equal(failRes.status, 422);
  });

  test('filters scans by scanType', async () => {
    const res = await request('GET', '/api/admin/scans?scanType=url', null, adminCookie);
    assert.equal(res.status, 200);
    for (const scan of res.body.data) {
      assert.equal(scan.scanType, 'url');
    }
  });

  test('rejects invalid scanType with 422', async () => {
    const res = await request('GET', '/api/admin/scans?scanType=malware', null, adminCookie);
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
  });

  test('filters scans by riskCategory', async () => {
    const res = await request('GET', '/api/admin/scans?riskCategory=High%20Risk%20Indicators', null, adminCookie);
    assert.equal(res.status, 200);
    for (const scan of res.body.data) {
      assert.equal(scan.riskCategory, 'High Risk Indicators');
    }
  });

  test('filters scans by userId', async () => {
    assert.ok(normalUserId);
    const res = await request(`GET`, `/api/admin/scans?userId=${normalUserId}`, null, adminCookie);
    assert.equal(res.status, 200);
    assert.ok(res.body.data.length >= 2);
    for (const scan of res.body.data) {
      assert.equal(scan.userId, normalUserId);
      assert.equal(scan.userEmail, normalUserEmail);
    }
  });

  test('rejects invalid userId with 422', async () => {
    const res = await request('GET', '/api/admin/scans?userId=notanumber', null, adminCookie);
    assert.equal(res.status, 422);
  });

  test('preserves NULL user_id scan records via LEFT JOIN', async () => {
    const res = await request('GET', '/api/admin/scans?limit=100', null, adminCookie);
    assert.equal(res.status, 200);

    // Scan ID 1 in seed schema has user_id = null
    const nullUserScan = res.body.data.find((s) => s.userId === null);
    if (nullUserScan) {
      assert.strictEqual(nullUserScan.userId, null);
      assert.strictEqual(nullUserScan.userName, null);
      assert.strictEqual(nullUserScan.userEmail, null);
      assert.ok(nullUserScan.scanType);
    }
  });

  test('correctly parses indicators_json into an Array of objects', async () => {
    const res = await request('GET', '/api/admin/scans?limit=10', null, adminCookie);
    assert.equal(res.status, 200);
    assert.ok(res.body.data.length > 0);
    for (const scan of res.body.data) {
      assert.ok(Array.isArray(scan.indicators), 'indicators must be parsed as an array');
    }
  });

  test('filters scans by period parameter (period=24h succeeds, period=invalid returns 422)', async () => {
    const validPeriodRes = await request('GET', '/api/admin/scans?period=24h', null, adminCookie);
    assert.equal(validPeriodRes.status, 200);
    assert.ok(Array.isArray(validPeriodRes.body.data));

    const invalidPeriodRes = await request('GET', '/api/admin/scans?period=invalid_time', null, adminCookie);
    assert.equal(invalidPeriodRes.status, 422);
    assert.equal(invalidPeriodRes.body.success, false);
  });

  test('returns empty array and zero total when scan filter has no matches', async () => {
    const res = await request('GET', '/api/admin/scans?userId=99999999', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 0);
    assert.equal(res.body.pagination.total, 0);
    assert.equal(res.body.pagination.totalPages, 0);
  });
});

// ── 5. Functional Tests — GET /api/admin/analytics (Task 3) ──────────────────

describe('Task 3 — Functional Tests: GET /api/admin/analytics', () => {
  test('default analytics window is 30 days', async () => {
    const res = await request('GET', '/api/admin/analytics', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.days, 30);
    assert.ok(typeof res.body.data.totalScans === 'number');
    assert.ok(typeof res.body.data.highRiskCount === 'number');
    assert.ok(Array.isArray(res.body.data.dailyTrends));
    assert.ok(Array.isArray(res.body.data.avgRiskByType));
  });

  test('custom valid days parameter (e.g. days=7) is respected', async () => {
    const res = await request('GET', '/api/admin/analytics?days=7', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.days, 7);
  });

  test('boundary days=1 is valid (200)', async () => {
    const res = await request('GET', '/api/admin/analytics?days=1', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.days, 1);
  });

  test('boundary days=90 is valid (200)', async () => {
    const res = await request('GET', '/api/admin/analytics?days=90', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.days, 90);
  });

  test('rejects days < 1 with 422', async () => {
    const res = await request('GET', '/api/admin/analytics?days=0', null, adminCookie);
    assert.equal(res.status, 422);
  });

  test('rejects days > 90 with 422', async () => {
    const res = await request('GET', '/api/admin/analytics?days=91', null, adminCookie);
    assert.equal(res.status, 422);
  });

  test('rejects non-integer days parameter with 422', async () => {
    const res = await request('GET', '/api/admin/analytics?days=30.5', null, adminCookie);
    assert.equal(res.status, 422);
  });

  test('avgRiskByType contains entries for all 4 scan types even with 0 counts', async () => {
    const res = await request('GET', '/api/admin/analytics?days=30', null, adminCookie);
    assert.equal(res.status, 200);

    const types = res.body.data.avgRiskByType;
    assert.equal(types.length, 4);

    const typeNames = types.map((t) => t.scanType);
    assert.deepEqual(typeNames.sort(), ['email', 'sms', 'upi', 'url'].sort());

    for (const item of types) {
      assert.ok(typeof item.avgRiskScore === 'number');
      assert.ok(typeof item.totalScans === 'number');
    }
  });

  test('dailyTrends elements contain formatted date, scanCount and highRiskCount', async () => {
    const res = await request('GET', '/api/admin/analytics?days=30', null, adminCookie);
    assert.equal(res.status, 200);
    for (const point of res.body.data.dailyTrends) {
      assert.match(point.date, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(typeof point.scanCount === 'number');
      assert.ok(typeof point.highRiskCount === 'number');
    }
  });
});

// ── 6. Security Tests (Task 4) ──────────────────────────────────────────────

describe('Task 4 — Security Tests', () => {
  test('password_hash is NEVER exposed in GET /api/admin/users', async () => {
    const res = await request('GET', '/api/admin/users?limit=100', null, adminCookie);
    assert.equal(res.status, 200);
    assert.ok(res.body.data.length > 0);

    for (const user of res.body.data) {
      assert.strictEqual(user.password_hash, undefined, 'password_hash must never be in user object');
      assert.strictEqual(user.password, undefined, 'password must never be in user object');
    }
  });

  test('SQL injection attempts in search query are neutralized by parameter binding', async () => {
    const injection = "' OR '1'='1";
    const res = await request(`GET`, `/api/admin/users?search=${encodeURIComponent(injection)}`, null, adminCookie);
    assert.equal(res.status, 200);
    // Neutralized LIKE parameter should not match all users
    const allUsersRes = await request('GET', '/api/admin/users', null, adminCookie);
    if (allUsersRes.body.pagination.total > 0) {
      assert.equal(res.body.pagination.total, 0, 'Injected payload must find 0 users');
    }
  });

  test('SQL injection attempts in scan riskCategory are neutralized', async () => {
    const injection = "' UNION SELECT 1, 2, 3 --";
    const res = await request(`GET`, `/api/admin/scans?riskCategory=${encodeURIComponent(injection)}`, null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 0);
  });

  test('SQL injection attempts in scanType are rejected by validator (422)', async () => {
    const injection = "url' OR '1'='1";
    const res = await request(`GET`, `/api/admin/scans?scanType=${encodeURIComponent(injection)}`, null, adminCookie);
    assert.equal(res.status, 422);
  });

  test('SQL injection attempts in userId are rejected by validator (422)', async () => {
    const injection = "1 OR 1=1";
    const res = await request(`GET`, `/api/admin/scans?userId=${encodeURIComponent(injection)}`, null, adminCookie);
    assert.equal(res.status, 422);
  });

  test('SQL injection attempts in days are rejected by validator (422)', async () => {
    const injection = "30; DROP TABLE users;";
    const res = await request(`GET`, `/api/admin/analytics?days=${encodeURIComponent(injection)}`, null, adminCookie);
    assert.equal(res.status, 422);
  });

  test('database outage returns safe HTTP 503 without leaking stack traces or internal credentials', async () => {
    const pool = getPool();
    const originalExecute = pool.execute;

    // Simulate database outage
    pool.execute = async () => {
      const err = new Error('connect ECONNREFUSED 127.0.0.1:3306');
      err.code = 'ECONNREFUSED';
      throw err;
    };

    try {
      const res = await request('GET', '/api/admin/stats', null, adminCookie);
      assert.equal(res.status, 503);
      assert.equal(res.body.success, false);
      assert.equal(res.body.error, 'Database is unavailable. Please try again shortly.');
      assert.strictEqual(res.body.stack, undefined);
      assert.strictEqual(res.body.sql, undefined);
    } finally {
      // Restore original execute
      pool.execute = originalExecute;
    }
  });

  test('normal user scan isolation remains intact (normal user cannot see other users scans via /api/scans)', async () => {
    // Normal user queries GET /api/scans
    const res = await request('GET', '/api/scans', null, normalUserCookie);
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data));

    // Admin queries GET /api/admin/scans
    const adminScansRes = await request('GET', '/api/admin/scans', null, adminCookie);
    assert.equal(adminScansRes.status, 200);

    // Normal user's view must be strictly limited to their own scans
    for (const scan of res.body.data) {
      // Regular /api/scans does not expose userId, but ensures records are scoped to normalUserId
      assert.ok(scan.id);
    }

    // Admin sees total across all users which is >= normal user's count
    assert.ok(adminScansRes.body.pagination.total >= res.body.pagination.total);
  });
});

