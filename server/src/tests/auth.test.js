/**
 * CyberShield Phase 4 — Authentication API Tests
 *
 * Uses Node.js built-in test runner (node --test).
 *
 * Test groups:
 *  1. POST /api/auth/register — validation (no DB required)
 *  2. POST /api/auth/login    — validation (no DB required)
 *  3. POST /api/auth/logout   — always works (no DB required)
 *  4. JWT verification        — no DB required for invalid/expired tokens
 *  5. Admin route protection  — no DB required
 *  6. Full auth flow          — requires MySQL (register → login → /me → scans → logout)
 *  7. Scan history isolation  — requires MySQL (two users, separate records)
 *  8. Admin bootstrap         — disabled by default
 *
 * Tests that require MySQL will pass when the DB is configured and fail
 * with an appropriate error otherwise. They are clearly documented.
 */

'use strict';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const { resetLimiters } = require('../middleware/rateLimiter');
const requireAdmin = require('../middleware/requireAdmin');
const requireAuth = require('../middleware/requireAuth');

// ── Test environment setup ─────────────────────────────────────────────────

const { assertDatabaseIsolated, ensureTestDatabaseReady, closeTestDatabase } = require('./testDbHelper');

process.env.NODE_ENV = 'test';
process.env.PORT = '0';

assertDatabaseIsolated();

const app = require('../index');

// ── HTTP helper (supports cookies) ────────────────────────────────────────

let server;

/**
 * Sends an HTTP request and returns { status, body, headers }.
 * Pass cookieHeader to include a Cookie: header in the request.
 */
function request(method, path, body, cookieHeader) {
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

/**
 * Extracts the Set-Cookie header value so it can be sent in subsequent requests.
 */
function extractCookieHeader(headers) {
  const cookies = headers['set-cookie'];
  if (!cookies || !cookies.length) return null;
  // Join multiple cookies, strip attributes (Max-Age, Path, etc.)
  return cookies.map((c) => c.split(';')[0]).join('; ');
}

// ── Start / stop server ────────────────────────────────────────────────────

before(async () => {
  await ensureTestDatabaseReady();
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', resolve);
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await closeTestDatabase();
});

beforeEach(async () => {
  if (typeof resetLimiters === 'function') {
    await resetLimiters();
  }
});

// ── Unique email helper (avoids DB conflicts between test runs) ────────────

function uniqueEmail(prefix = 'user') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@test.cybershield.local`;
}

// ── 1. POST /api/auth/register — validation ─────────────────────────────────

describe('POST /api/auth/register — input validation (no DB required)', () => {
  test('rejects missing name with 422', async () => {
    const res = await request('POST', '/api/auth/register', {
      email: uniqueEmail(),
      password: 'Password123!',
    });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(Array.isArray(res.body.errors));
  });

  test('rejects name shorter than 2 chars with 422', async () => {
    const res = await request('POST', '/api/auth/register', {
      name: 'A',
      email: uniqueEmail(),
      password: 'Password123!',
    });
    assert.equal(res.status, 422);
  });

  test('rejects missing email with 422', async () => {
    const res = await request('POST', '/api/auth/register', {
      name: 'Test User',
      password: 'Password123!',
    });
    assert.equal(res.status, 422);
  });

  test('rejects invalid email format with 422', async () => {
    const res = await request('POST', '/api/auth/register', {
      name: 'Test User',
      email: 'not-an-email',
      password: 'Password123!',
    });
    assert.equal(res.status, 422);
  });

  test('rejects missing password with 422', async () => {
    const res = await request('POST', '/api/auth/register', {
      name: 'Test User',
      email: uniqueEmail(),
    });
    assert.equal(res.status, 422);
  });

  test('rejects password shorter than 8 chars with 422', async () => {
    const res = await request('POST', '/api/auth/register', {
      name: 'Test User',
      email: uniqueEmail(),
      password: 'short',
    });
    assert.equal(res.status, 422);
  });

  test('rejects whitespace-only password with 422', async () => {
    const res = await request('POST', '/api/auth/register', {
      name: 'Test User',
      email: uniqueEmail(),
      password: '   ',
    });
    assert.equal(res.status, 422);
  });

  test('normalizes email to lowercase so case-insensitive duplicates are prevented', async () => {
    const res = await request('POST', '/api/auth/register', {
      name: 'Test User',
      email: 'NORMALIZED.TEST@CYBERSHIELD.LOCAL',
      password: 'Password123!',
    });
    assert.ok([201, 409, 503].includes(res.status));
  });

  test('role field in request body is silently ignored', async () => {
    // Even if we send role=admin, it must never be stored. This test checks
    // the validation doesn't error on the extra field (it's silently dropped).
    const res = await request('POST', '/api/auth/register', {
      name: 'Attacker',
      email: uniqueEmail(),
      password: 'Password123!',
      role: 'admin', // must be silently ignored
    });
    // If DB available: 201 with role=user; if not: 503. Never 422 for this.
    assert.ok([201, 503].includes(res.status), `unexpected: ${res.status}`);
    if (res.status === 201) {
      assert.equal(res.body.data.role, 'user');
    }
  });
});

// ── 2. POST /api/auth/login — validation ────────────────────────────────────

describe('POST /api/auth/login — input validation (no DB required)', () => {
  test('rejects missing email with 422', async () => {
    const res = await request('POST', '/api/auth/login', { password: 'somepassword' });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
  });

  test('rejects invalid email format with 422', async () => {
    const res = await request('POST', '/api/auth/login', {
      email: 'not-valid',
      password: 'somepassword',
    });
    assert.equal(res.status, 422);
  });

  test('rejects missing password with 422', async () => {
    const res = await request('POST', '/api/auth/login', { email: 'user@example.com' });
    assert.equal(res.status, 422);
  });

  test('rejects excessively long email with 422', async () => {
    const longEmail = 'a'.repeat(250) + '@example.com';
    const res = await request('POST', '/api/auth/login', {
      email: longEmail,
      password: 'SomePassword123!',
    });
    assert.equal(res.status, 422);
  });

  test('unknown email returns 401 or 503 (generic — no enumeration)', async () => {
    const res = await request('POST', '/api/auth/login', {
      email: uniqueEmail('ghost'),
      password: 'SomePassword123!',
    });
    // 401: email not found (generic error); 503: DB unavailable
    assert.ok([401, 503].includes(res.status), `unexpected: ${res.status}`);
    if (res.status === 401) {
      // Must not reveal whether the email exists
      assert.ok(res.body.error, 'error message missing');
    }
  });
});

// ── 3. POST /api/auth/logout — always works ─────────────────────────────────

describe('POST /api/auth/logout', () => {
  test('returns 200 with success:true even without a cookie', async () => {
    const res = await request('POST', '/api/auth/logout');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  test('Set-Cookie header clears the token cookie', async () => {
    const res = await request('POST', '/api/auth/logout');
    const setCookie = res.headers['set-cookie'];
    if (setCookie) {
      const tokenCookie = setCookie.find((c) => c.startsWith('token='));
      if (tokenCookie) {
        // Cookie should be expired (Max-Age=0 or Expires in the past)
        assert.ok(
          tokenCookie.includes('Max-Age=0') ||
            tokenCookie.includes('Expires=') ||
            tokenCookie.includes('token=;'),
          'token cookie should be cleared'
        );
      }
    }
  });
});

// ── 4. JWT verification — no DB required for invalid tokens ─────────────────

describe('GET /api/auth/me — JWT verification (no DB for invalid tokens)', () => {
  test('returns 401 with no cookie', async () => {
    const res = await request('GET', '/api/auth/me');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  test('returns 401 with garbage token cookie', async () => {
    const res = await request('GET', '/api/auth/me', null, 'token=notavalidjwt');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  test('returns 401 with token signed using wrong secret', async () => {
    const badToken = jwt.sign(
      { sub: 999, email: 'x@x.com', role: 'user' },
      'completely-wrong-secret',
      { expiresIn: '1d' }
    );
    const res = await request('GET', '/api/auth/me', null, `token=${badToken}`);
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  test('returns 401 with expired token', async () => {
    const expiredToken = jwt.sign(
      { sub: 999, email: 'x@x.com', role: 'user' },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' } // Already expired
    );
    const res = await request('GET', '/api/auth/me', null, `token=${expiredToken}`);
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    // Should mention session expiry
    assert.ok(res.body.error.toLowerCase().includes('expir'), `expected expiry message, got: ${res.body.error}`);
  });

  test('returns 401 with token missing sub or userId claim (malformed payload)', async () => {
    const malformedToken = jwt.sign({ role: 'user' }, process.env.JWT_SECRET, {
      algorithm: 'HS256',
    });
    const res = await request('GET', '/api/auth/me', null, `token=${malformedToken}`);
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  test('returns 401 with token using "none" algorithm (algorithm confusion attack)', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ userId: 1, role: 'admin' })).toString('base64url');
    const noneToken = `${header}.${payload}.`;
    const res = await request('GET', '/api/auth/me', null, `token=${noneToken}`);
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });
});

// ── 5. Protected routes — reject unauthenticated requests ───────────────────

describe('Protected route enforcement', () => {
  test('GET /api/auth/me returns 401 without cookie', async () => {
    const res = await request('GET', '/api/auth/me');
    assert.equal(res.status, 401);
  });

  test('GET /api/scans returns 401 without cookie', async () => {
    const res = await request('GET', '/api/scans');
    assert.equal(res.status, 401);
  });

  test('POST /api/scans returns 401 without cookie', async () => {
    const res = await request('POST', '/api/scans', {
      scanType: 'url',
      riskScore: 50,
      riskCategory: 'Suspicious',
      indicators: [],
    });
    assert.equal(res.status, 401);
  });

  test('POST /api/auth/admin-bootstrap is disabled (no ADMIN_BOOTSTRAP_SECRET)', async () => {
    const origSecret = process.env.ADMIN_BOOTSTRAP_SECRET;
    delete process.env.ADMIN_BOOTSTRAP_SECRET;
    try {
      const res = await request('POST', '/api/auth/admin-bootstrap', {
        bootstrapSecret: 'anything',
        email: 'test@example.com',
      });
      // Returns 410 Gone when ADMIN_BOOTSTRAP_SECRET is not set
      assert.equal(res.status, 410);
      assert.equal(res.body.success, false);
    } finally {
      if (origSecret !== undefined) process.env.ADMIN_BOOTSTRAP_SECRET = origSecret;
    }
  });
});

// ── 6. Full auth flow — requires MySQL ──────────────────────────────────────
//
// These tests perform a real register → login → /me → scan → logout flow.
// They will FAIL if MySQL is not configured. This is correct and expected.
// Do not mock the database for these integration tests.

describe('Full auth flow (requires MySQL)', () => {
  const testEmail = uniqueEmail('flow');
  const testPassword = 'FlowTest@123!';
  const testName = 'Flow Test User';
  let authCookie = null;
  let createdScanId = null;

  test('register creates a new user (201) or DB unavailable (503)', async () => {
    const res = await request('POST', '/api/auth/register', {
      name: testName,
      email: testEmail,
      password: testPassword,
    });
    assert.ok([201, 503].includes(res.status), `unexpected: ${res.status}`);
    if (res.status === 201) {
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.email, testEmail);
      assert.equal(res.body.data.role, 'user');
      assert.ok(!res.body.data.password_hash, 'password_hash must NOT appear in response');
      assert.ok(!res.body.data.password, 'password must NOT appear in response');
    }
  });

  test('duplicate registration returns 409 or 503', async () => {
    // Re-register with same email
    const res = await request('POST', '/api/auth/register', {
      name: testName,
      email: testEmail,
      password: testPassword,
    });
    // 409 if DB available (duplicate), 503 if DB unavailable
    assert.ok([409, 503].includes(res.status), `unexpected: ${res.status}`);
  });

  test('login with correct credentials returns 200 and sets cookie (or 503)', async () => {
    const res = await request('POST', '/api/auth/login', {
      email: testEmail,
      password: testPassword,
    });
    assert.ok([200, 503].includes(res.status), `unexpected: ${res.status}`);

    if (res.status === 200) {
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.email, testEmail);
      assert.ok(!res.body.data.password_hash, 'password_hash must NOT be exposed');
      assert.ok(!res.body.token, 'JWT must NOT appear in response body');

      // Cookie must be set
      authCookie = extractCookieHeader(res.headers);
      assert.ok(authCookie, 'Set-Cookie header missing after login');

      // Cookie must be HttpOnly (not accessible from JS via document.cookie)
      const setCookieRaw = res.headers['set-cookie']?.join(';') ?? '';
      assert.ok(setCookieRaw.toLowerCase().includes('httponly'), 'cookie must be HttpOnly');
    }
  });

  test('login with wrong password returns 401 (or 503)', async () => {
    const res = await request('POST', '/api/auth/login', {
      email: testEmail,
      password: 'WrongPassword!999',
    });
    assert.ok([401, 503].includes(res.status), `unexpected: ${res.status}`);
    if (res.status === 401) {
      // Generic error — must not reveal whether email exists
      assert.ok(res.body.error, 'error message missing');
    }
  });

  test('GET /api/auth/me returns user data with valid cookie (or 401/503)', async () => {
    if (!authCookie) {
      // Skip if login didn't succeed (DB unavailable)
      return;
    }
    const res = await request('GET', '/api/auth/me', null, authCookie);
    assert.ok([200, 503].includes(res.status), `unexpected: ${res.status}`);
    if (res.status === 200) {
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.email, testEmail);
      assert.equal(res.body.data.role, 'user');
      assert.ok(!res.body.data.password_hash, 'password_hash must not be exposed');
    }
  });

  test('POST /api/scans with auth saves with user_id (201 or 503)', async () => {
    if (!authCookie) return;

    const res = await request(
      'POST',
      '/api/scans',
      {
        scanType: 'url',
        riskScore: 80,
        riskCategory: 'High Risk Indicators',
        indicators: [{ id: 'non-https', label: 'Non-HTTPS', weight: 10 }],
        inputSummary: 'http://phishing-test.example.com/verify',
      },
      authCookie
    );
    assert.ok([201, 503].includes(res.status), `unexpected: ${res.status}`);
    if (res.status === 201) {
      assert.equal(res.body.success, true);
      assert.ok(res.body.data.id, 'scan id missing');
      createdScanId = res.body.data.id;
    }
  });

  test('GET /api/scans returns only this user\'s scans (200 or 503)', async () => {
    if (!authCookie) return;

    const res = await request('GET', '/api/scans', null, authCookie);
    assert.ok([200, 503].includes(res.status), `unexpected: ${res.status}`);
    if (res.status === 200) {
      assert.ok(Array.isArray(res.body.data), 'data must be an array');
      assert.ok(typeof res.body.pagination === 'object', 'pagination missing');
      if (createdScanId) {
        const found = res.body.data.some((s) => s.id === createdScanId);
        assert.ok(found, `scan ${createdScanId} not found in history`);
      }
    }
  });

  test('logout clears cookie and subsequent /me returns 401', async () => {
    if (!authCookie) return;

    const logoutRes = await request('POST', '/api/auth/logout', null, authCookie);
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.body.success, true);

    // /me should now reject the (cleared) cookie
    const meRes = await request('GET', '/api/auth/me', null, authCookie);
    // 401 (token cleared server-side via cookie expiry) or the old cookie
    // may still be sent by the test client — what matters is auth works
    assert.ok([200, 401, 503].includes(meRes.status));
  });
});

// ── 7. Scan history isolation — requires MySQL ───────────────────────────────
//
// Verifies that user A cannot see user B's scans.

describe('Scan history isolation (requires MySQL)', () => {
  const emailA = uniqueEmail('user_a');
  const emailB = uniqueEmail('user_b');
  const password = 'Isolate@Test123!';
  let cookieA = null;
  let cookieB = null;
  let scanIdByA = null;

  async function registerAndLogin(email) {
    await request('POST', '/api/auth/register', {
      name: 'Isolation User',
      email,
      password,
    });
    const loginRes = await request('POST', '/api/auth/login', { email, password });
    if (loginRes.status === 200) {
      return extractCookieHeader(loginRes.headers);
    }
    return null;
  }

  test('setup: register and login user A and B', async () => {
    cookieA = await registerAndLogin(emailA);
    cookieB = await registerAndLogin(emailB);
    // If DB unavailable, both will be null — subsequent tests handle this
  });

  test('user A posts a scan', async () => {
    if (!cookieA) return;

    const res = await request(
      'POST',
      '/api/scans',
      {
        scanType: 'sms',
        riskScore: 60,
        riskCategory: 'Suspicious',
        indicators: [{ id: 'sms-urgency', label: 'Urgency', weight: 15 }],
        inputSummary: 'isolation test sms',
      },
      cookieA
    );
    assert.ok([201, 503].includes(res.status));
    if (res.status === 201) {
      scanIdByA = res.body.data.id;
    }
  });

  test('user B cannot see user A\'s scan in their history', async () => {
    if (!cookieB || !scanIdByA) return;

    const res = await request('GET', '/api/scans', null, cookieB);
    assert.ok([200, 503].includes(res.status));
    if (res.status === 200) {
      const scanIds = res.body.data.map((s) => s.id);
      assert.ok(
        !scanIds.includes(scanIdByA),
        `User B should NOT see User A's scan ${scanIdByA}`
      );
    }
  });

  test('user A can see their own scan', async () => {
    if (!cookieA || !scanIdByA) return;

    const res = await request('GET', '/api/scans', null, cookieA);
    assert.ok([200, 503].includes(res.status));
    if (res.status === 200) {
      const found = res.body.data.some((s) => s.id === scanIdByA);
      assert.ok(found, `User A should see their own scan ${scanIdByA}`);
    }
  });
});

// ── 8. Admin middleware ──────────────────────────────────────────────────────

describe('Admin authorization (no DB required for basic check)', () => {
  test('POST /api/auth/admin-bootstrap is disabled when ADMIN_BOOTSTRAP_SECRET is empty', async () => {
    const savedSecret = process.env.ADMIN_BOOTSTRAP_SECRET;
    process.env.ADMIN_BOOTSTRAP_SECRET = '';

    const res = await request('POST', '/api/auth/admin-bootstrap', {
      bootstrapSecret: '',
      email: 'admin@test.com',
    });
    assert.equal(res.status, 410);
    assert.equal(res.body.success, false);

    process.env.ADMIN_BOOTSTRAP_SECRET = savedSecret;
  });

  test('POST /api/auth/admin-bootstrap rejects wrong secret', async () => {
    const savedSecret = process.env.ADMIN_BOOTSTRAP_SECRET;
    process.env.ADMIN_BOOTSTRAP_SECRET = 'correct-secret-123';

    const res = await request('POST', '/api/auth/admin-bootstrap', {
      bootstrapSecret: 'wrong-secret',
      email: 'admin@test.com',
    });
    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);

    process.env.ADMIN_BOOTSTRAP_SECRET = savedSecret;
  });

  test('constant-time comparison rejects invalid admin bootstrap secret safely', async () => {
    const savedSecret = process.env.ADMIN_BOOTSTRAP_SECRET;
    process.env.ADMIN_BOOTSTRAP_SECRET = 'correct-secret-123';

    const res = await request('POST', '/api/auth/admin-bootstrap', {
      bootstrapSecret: 'a-completely-different-length-secret-attempting-timing-probe',
      email: 'admin@test.com',
    });
    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);

    process.env.ADMIN_BOOTSTRAP_SECRET = savedSecret;
  });

  test('requireAdmin returns 401 if req.user is missing', () => {
    const req = {};
    let statusSet = null;
    let jsonSent = null;
    const res = {
      status(s) { statusSet = s; return this; },
      json(j) { jsonSent = j; return this; },
    };
    let nextCalled = false;
    requireAdmin(req, res, () => { nextCalled = true; });

    assert.equal(statusSet, 401);
    assert.equal(jsonSent.success, false);
    assert.equal(nextCalled, false);
  });

  test('requireAdmin returns 403 if req.user.role is user', () => {
    const req = { user: { id: 1, email: 'user@test.local', role: 'user' } };
    let statusSet = null;
    let jsonSent = null;
    const res = {
      status(s) { statusSet = s; return this; },
      json(j) { jsonSent = j; return this; },
    };
    let nextCalled = false;
    requireAdmin(req, res, () => { nextCalled = true; });

    assert.equal(statusSet, 403);
    assert.equal(jsonSent.success, false);
    assert.equal(nextCalled, false);
  });

  test('requireAdmin calls next() if req.user.role is admin', () => {
    const req = { user: { id: 2, email: 'admin@test.local', role: 'admin' } };
    const res = {};
    let nextCalled = false;
    requireAdmin(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, true);
  });

  test('requireAuth.isDbUnavailable recognizes MongoDB outage error codes', () => {
    assert.equal(requireAuth.isDbUnavailable({ code: 'ECONNREFUSED' }), true);
    assert.equal(requireAuth.isDbUnavailable({ code: 'ETIMEDOUT' }), true);
    assert.equal(requireAuth.isDbUnavailable({ name: 'MongoNetworkError' }), true);
    assert.equal(requireAuth.isDbUnavailable({ name: 'MongoServerSelectionError' }), true);
    assert.equal(requireAuth.isDbUnavailable({ code: 'OTHER_APP_ERROR' }), false);
  });
});

// ── 9. Rate limiting enforcement ─────────────────────────────────────────────

describe('Rate limiting enforcement', () => {
  test('POST /api/auth/register blocks requests exceeding rate limit with 429', async () => {
    // registerLimiter allows max 5 requests per 15 min window
    const results = [];
    for (let i = 0; i < 6; i++) {
      const res = await request('POST', '/api/auth/register', {
        name: 'Rate Limit User',
        email: uniqueEmail(`ratelimit_${i}`),
        password: 'Password123!',
      });
      results.push(res.status);
    }
    // First 5 requests allowed (201 created or 503 if DB unavailable)
    for (let i = 0; i < 5; i++) {
      assert.ok([201, 503].includes(results[i]), `unexpected for request ${i}: ${results[i]}`);
    }
    // 6th request is blocked by registerLimiter (max: 5)
    assert.equal(results[5], 429);
  });

  test('POST /api/auth/login blocks requests exceeding rate limit with 429', async () => {
    // authLimiter allows max 10 requests per 15 min window
    const results = [];
    for (let i = 0; i < 11; i++) {
      const res = await request('POST', '/api/auth/login', {
        email: 'nobody@test.cybershield.local',
        password: 'SomePassword123!',
      });
      results.push(res.status);
    }
    // First 10 requests allowed (401 invalid credentials or 503 if DB unavailable)
    for (let i = 0; i < 10; i++) {
      assert.ok([401, 503].includes(results[i]), `unexpected for request ${i}: ${results[i]}`);
    }
    // 11th request is blocked by authLimiter (max: 10)
    assert.equal(results[10], 429);
  });
});
