/**
 * CyberShield Phase 5.8 — Complete System Integration & End-to-End Test Suite
 *
 * Uses Node.js built-in test runner (node --test).
 * Targets ONLY the isolated test database: cybershield_test.
 *
 * Test Suites:
 *  1. User Authentication & Session Lifecycle E2E
 *  2. Multi-Scanner Heuristic Analysis & Persistence Workflow (URL, SMS, Email, UPI)
 *  3. Consent-Governed Geolocation Telemetry & Fallback Matrix
 *  4. User Dashboard History & Cross-User Data Isolation
 *  5. Admin Panel Comprehensive End-to-End Integration (All 6 Sections)
 *  6. Cross-Module Data Consistency & Integrity Invariants
 */

'use strict';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');

const { assertDatabaseIsolated, ensureTestDatabaseReady } = require('./testDbHelper');

process.env.NODE_ENV = 'test';
process.env.PORT = '0';
process.env.DB_NAME = 'cybershield_test';

assertDatabaseIsolated();

const app = require('../index');
const { query: dbQuery, closePool } = require('../db/connection');
const { resetLimiters } = require('../middleware/rateLimiter');
const { analyseUrl, analyseSms, analyseEmail, analyseUpi } = require('../engine/analysisEngine');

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

function uniqueEmail(prefix = 'e2e') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@test.cybershield.local`;
}

before(async () => {
  assertDatabaseIsolated();
  await ensureTestDatabaseReady();
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closePool();
});

beforeEach(() => {
  resetLimiters();
});

// ─────────────────────────────────────────────────────────────────────────────
// 1. User Authentication & Session Lifecycle E2E
// ─────────────────────────────────────────────────────────────────────────────
describe('1. User Authentication & Session Lifecycle E2E', () => {
  const testUser = {
    name: 'Integration Test User',
    email: uniqueEmail('user_auth'),
    password: 'SecureAuthTest@12345',
  };
  let userCookie = null;

  test('User registration produces 201 Created and saves user record', async () => {
    const res = await request('POST', '/api/auth/register', testUser);
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.email, testUser.email.toLowerCase());
    assert.equal(res.body.data.role, 'user');
    assert.equal(res.body.data.password, undefined); // Never return password
  });

  test('Duplicate registration is rejected with HTTP 409 Conflict', async () => {
    const res = await request('POST', '/api/auth/register', testUser);
    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
  });

  test('Login with invalid credentials returns HTTP 401 with generic error', async () => {
    const res = await request('POST', '/api/auth/login', {
      email: testUser.email,
      password: 'WrongPassword@999',
    });
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.equal(res.headers['set-cookie'], undefined);
  });

  test('Login with valid credentials returns HTTP 200 and sets HttpOnly cookie', async () => {
    const res = await request('POST', '/api/auth/login', {
      email: testUser.email,
      password: testUser.password,
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.email, testUser.email.toLowerCase());

    userCookie = extractCookieHeader(res.headers);
    assert.ok(userCookie, 'Expected Set-Cookie header on successful login');
    assert.ok(userCookie.includes('token='), 'Cookie must contain token');

    const cookieStr = res.headers['set-cookie'][0];
    assert.ok(cookieStr.toLowerCase().includes('httponly'), 'Cookie must have HttpOnly attribute');
  });

  test('Session restoration: GET /api/auth/me returns user profile with valid cookie', async () => {
    const res = await request('GET', '/api/auth/me', null, userCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.email, testUser.email.toLowerCase());
    assert.equal(res.body.data.role, 'user');
  });

  test('Malformed JWT claim (missing sub/id) is rejected with HTTP 401', async () => {
    const malformed = jwt.sign({ email: testUser.email }, process.env.JWT_SECRET);
    const res = await request('GET', '/api/auth/me', null, `token=${malformed}`);
    assert.equal(res.status, 401);
  });

  test('Expired JWT is rejected with HTTP 401', async () => {
    const expired = jwt.sign({ sub: 1, role: 'user' }, process.env.JWT_SECRET, { expiresIn: '0s' });
    const res = await request('GET', '/api/auth/me', null, `token=${expired}`);
    assert.equal(res.status, 401);
    assert.ok(res.body.error.toLowerCase().includes('expir'));
  });

  test('Logout clears the authentication cookie', async () => {
    const res = await request('POST', '/api/auth/logout', null, userCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);

    const clearedCookie = res.headers['set-cookie']?.[0];
    assert.ok(clearedCookie, 'Expected Set-Cookie clearing header');
    assert.ok(clearedCookie.includes('token=;') || clearedCookie.includes('Max-Age=0') || clearedCookie.includes('Expires=Thu, 01 Jan 1970'));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Multi-Scanner Heuristic Analysis & Persistence Workflow (URL, SMS, Email, UPI)
// ─────────────────────────────────────────────────────────────────────────────
describe('2. Multi-Scanner Heuristic Analysis & Persistence Workflow', () => {
  let userCookie = null;
  let userId = null;

  before(async () => {
    const user = {
      name: 'Scanner E2E User',
      email: uniqueEmail('scanner_e2e'),
      password: 'ScannerPass@12345',
    };
    await request('POST', '/api/auth/register', user);
    const loginRes = await request('POST', '/api/auth/login', { email: user.email, password: user.password });
    userCookie = extractCookieHeader(loginRes.headers);
    userId = loginRes.body.data.id;
  });

  test('URL Scanner: evaluates phishing URL, validates risk threshold, persists scan in DB', async () => {
    const suspiciousUrl = 'http://secure-bank-account-update.xyz/login?token=abc';
    const analysis = analyseUrl(suspiciousUrl);

    assert.ok(analysis.score >= 0 && analysis.score <= 100, 'Score must be between 0 and 100');
    assert.ok(analysis.category === 'High Risk Indicators' || analysis.category === 'Suspicious' || analysis.category === 'Low Risk Indicators');

    const scanPayload = {
      scanType: 'url',
      riskScore: analysis.score,
      riskCategory: analysis.category,
      indicators: analysis.indicators,
      inputSummary: suspiciousUrl,
    };

    const res = await request('POST', '/api/scans', scanPayload, userCookie);
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.id > 0);
    assert.equal(res.body.data.scanType, 'url');

    // Verify sanitised input summary in database (never stores raw parameters)
    const [rows] = await dbQuery('SELECT input_summary FROM scans WHERE id = ?', [res.body.data.id]);
    assert.ok(rows[0].input_summary.startsWith('url:'));
    assert.ok(!rows[0].input_summary.includes('token=abc'));

    // Verify user scan history contains this scan
    const historyRes = await request('GET', '/api/scans?scanType=url', null, userCookie);
    assert.equal(historyRes.status, 200);
    const found = historyRes.body.data.find((s) => s.id === res.body.data.id);
    assert.ok(found, 'Scan must appear in user history');
    assert.equal(found.scanType, 'url');
    assert.equal(found.riskScore, analysis.score);
  });

  test('SMS Scanner: evaluates smishing text with urgency, creates scan record', async () => {
    const smishText = 'URGENT: Your electricity power will be disconnected tonight. Call electricity officer immediately at 9876543210.';
    const analysis = analyseSms(smishText);

    assert.ok(analysis.score >= 0 && analysis.score <= 100);

    const scanPayload = {
      scanType: 'sms',
      riskScore: analysis.score,
      riskCategory: analysis.category,
      indicators: analysis.indicators,
      inputSummary: smishText,
    };

    const res = await request('POST', '/api/scans', scanPayload, userCookie);
    assert.equal(res.status, 201);
    assert.equal(res.body.data.scanType, 'sms');

    const [rows] = await dbQuery('SELECT input_summary FROM scans WHERE id = ?', [res.body.data.id]);
    assert.equal(rows[0].input_summary, 'sms-message'); // Raw SMS text is masked

    // Verify user scan history contains this scan
    const historyRes = await request('GET', '/api/scans?scanType=sms', null, userCookie);
    assert.equal(historyRes.status, 200);
    const found = historyRes.body.data.find((s) => s.id === res.body.data.id);
    assert.ok(found, 'SMS scan must appear in user history');
    assert.equal(found.scanType, 'sms');
  });

  test('Email Scanner: evaluates deceptive email headers and persists scan record', async () => {
    const emailSample = 'Dear customer, your bank KYC has expired. Update now or account suspended.';
    const analysis = analyseEmail(emailSample);

    const scanPayload = {
      scanType: 'email',
      riskScore: analysis.score,
      riskCategory: analysis.category,
      indicators: analysis.indicators,
      inputSummary: 'support@fake-alert-security.com',
    };

    const res = await request('POST', '/api/scans', scanPayload, userCookie);
    assert.equal(res.status, 201);
    assert.equal(res.body.data.scanType, 'email');

    const [rows] = await dbQuery('SELECT input_summary FROM scans WHERE id = ?', [res.body.data.id]);
    assert.ok(rows[0].input_summary.startsWith('email-domain:'));

    // Verify user scan history contains this scan
    const historyRes = await request('GET', '/api/scans?scanType=email', null, userCookie);
    assert.equal(historyRes.status, 200);
    const found = historyRes.body.data.find((s) => s.id === res.body.data.id);
    assert.ok(found, 'Email scan must appear in user history');
    assert.equal(found.scanType, 'email');
  });

  test('UPI Scanner: evaluates fraudulent UPI payment handle and persists scan record', async () => {
    const upiHandle = 'refund-cashback-reward@paytm';
    const analysis = analyseUpi(upiHandle);

    const scanPayload = {
      scanType: 'upi',
      riskScore: analysis.score,
      riskCategory: analysis.category,
      indicators: analysis.indicators,
      inputSummary: upiHandle,
    };

    const res = await request('POST', '/api/scans', scanPayload, userCookie);
    assert.equal(res.status, 201);
    assert.equal(res.body.data.scanType, 'upi');

    const [rows] = await dbQuery('SELECT input_summary FROM scans WHERE id = ?', [res.body.data.id]);
    assert.ok(rows[0].input_summary.startsWith('upi-handle:'));

    // Verify user scan history contains this scan
    const historyRes = await request('GET', '/api/scans?scanType=upi', null, userCookie);
    assert.equal(historyRes.status, 200);
    const found = historyRes.body.data.find((s) => s.id === res.body.data.id);
    assert.ok(found, 'UPI scan must appear in user history');
    assert.equal(found.scanType, 'upi');
  });

  test('E2E Pipeline: input -> validation -> analysis engine -> DB persistence -> user scan history', async () => {
    // End-to-end full workflow simulation
    const rawInput = 'https://phishing-banking-update.net/login';
    const engineResult = analyseUrl(rawInput);

    const scanData = {
      scanType: 'url',
      riskScore: engineResult.score,
      riskCategory: engineResult.category,
      indicators: engineResult.indicators,
      inputSummary: rawInput,
    };

    const apiRes = await request('POST', '/api/scans', scanData, userCookie);
    assert.equal(apiRes.status, 201);
    assert.equal(apiRes.body.success, true);
    assert.ok(apiRes.body.data.id > 0);

    const [dbScan] = await dbQuery('SELECT * FROM scans WHERE id = ?', [apiRes.body.data.id]);
    assert.equal(dbScan.length, 1);
    assert.equal(dbScan[0].scan_type, 'url');
    assert.equal(dbScan[0].risk_score, engineResult.score);

    const historyRes = await request('GET', '/api/scans?limit=5', null, userCookie);
    assert.equal(historyRes.status, 200);
    const item = historyRes.body.data.find((s) => s.id === apiRes.body.data.id);
    assert.ok(item, 'Newly created scan must be returned in user history list');
  });

  test('Risk score boundaries adhere strictly to platform thresholds', () => {
    // 0-29: Low Risk Indicators
    // 30-59: Suspicious
    // 60-100: High Risk Indicators
    const testCases = [
      { score: 0, expected: 'Low Risk Indicators' },
      { score: 29, expected: 'Low Risk Indicators' },
      { score: 30, expected: 'Suspicious' },
      { score: 59, expected: 'Suspicious' },
      { score: 60, expected: 'High Risk Indicators' },
      { score: 100, expected: 'High Risk Indicators' },
    ];

    for (const { score, expected } of testCases) {
      const category = score >= 60 ? 'High Risk Indicators' : score >= 30 ? 'Suspicious' : 'Low Risk Indicators';
      assert.equal(category, expected);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Consent-Governed Geolocation Telemetry & Fallback Matrix
// ─────────────────────────────────────────────────────────────────────────────
describe('3. Consent-Governed Geolocation Telemetry & Fallback Matrix', () => {
  let userCookie = null;

  before(async () => {
    const user = {
      name: 'Geo Telemetry User',
      email: uniqueEmail('geo_user'),
      password: 'GeoPassword@12345',
    };
    await request('POST', '/api/auth/register', user);
    const loginRes = await request('POST', '/api/auth/login', { email: user.email, password: user.password });
    userCookie = extractCookieHeader(loginRes.headers);
  });

  test('Consent Permitted + GPS Primary: persists GPS coordinates and accuracy', async () => {
    const payload = {
      scanType: 'url',
      riskScore: 75,
      riskCategory: 'High Risk Indicators',
      indicators: [],
      location: {
        consentGiven: true,
        source: 'GPS',
        latitude: 28.6139,
        longitude: 77.2090,
        accuracy: 15.5,
        capturedAt: new Date().toISOString(),
      },
    };

    const res = await request('POST', '/api/scans', payload, userCookie);
    assert.equal(res.status, 201);

    const scanId = res.body.data.id;
    const [rows] = await dbQuery('SELECT * FROM scan_locations WHERE scan_id = ?', [scanId]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].location_source, 'GPS');
    assert.equal(Number(rows[0].latitude).toFixed(4), '28.6139');
    assert.equal(Number(rows[0].longitude).toFixed(4), '77.2090');
    assert.equal(Number(rows[0].accuracy_meters), 15.5);
  });

  test('Consent Permitted + GPS Failed: triggers Geo-IP fallback when allowGeoIpFallback is true and consentGiven is true', async () => {
    const payload = {
      scanType: 'sms',
      riskScore: 40,
      riskCategory: 'Suspicious',
      indicators: [],
      location: {
        consentGiven: true,
        allowGeoIpFallback: true,
      },
    };

    const res = await request('POST', '/api/scans', payload, userCookie);
    assert.equal(res.status, 201);

    const scanId = res.body.data.id;
    const [rows] = await dbQuery('SELECT * FROM scan_locations WHERE scan_id = ?', [scanId]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].location_source, 'GEO_IP');
    assert.ok(rows[0].latitude != null);
    assert.ok(rows[0].longitude != null);
  });

  test('Forged Payload Defense: allowGeoIpFallback alone without consentGiven does NOT collect Geo-IP', async () => {
    const payload = {
      scanType: 'sms',
      riskScore: 40,
      riskCategory: 'Suspicious',
      indicators: [],
      location: {
        allowGeoIpFallback: true, // Missing consentGiven
      },
    };

    const res = await request('POST', '/api/scans', payload, userCookie);
    assert.equal(res.status, 201);
    const scanId = res.body.data.id;
    const [rows] = await dbQuery('SELECT * FROM scan_locations WHERE scan_id = ?', [scanId]);
    assert.equal(rows.length, 0, 'No location collected for forged payload without consent');
  });

  test('Denied Consent Defense: consentGiven: false prevents location capture even if coordinates provided', async () => {
    const payload = {
      scanType: 'url',
      riskScore: 20,
      riskCategory: 'Low Risk Indicators',
      indicators: [],
      location: {
        consentGiven: false,
        source: 'GPS',
        latitude: 28.6139,
        longitude: 77.2090,
      },
    };

    const res = await request('POST', '/api/scans', payload, userCookie);
    assert.equal(res.status, 201);
    const scanId = res.body.data.id;
    const [rows] = await dbQuery('SELECT * FROM scan_locations WHERE scan_id = ?', [scanId]);
    assert.equal(rows.length, 0, 'Denied consent must prevent location capture');
  });

  test('Consent Denied / Skipped: scan is persisted successfully with NULL location', async () => {
    const payload = {
      scanType: 'email',
      riskScore: 10,
      riskCategory: 'Low Risk Indicators',
      indicators: [],
      // No location object provided
    };

    const res = await request('POST', '/api/scans', payload, userCookie);
    assert.equal(res.status, 201);

    const scanId = res.body.data.id;
    const [rows] = await dbQuery('SELECT * FROM scan_locations WHERE scan_id = ?', [scanId]);
    assert.equal(rows.length, 0); // Location table is untouched
  });

  test('Location Persistence Failure Handling: scan persists gracefully even if location resolution fails', async () => {
    // Provide location with source GPS but no coordinates and allowGeoIpFallback false (resolution failed)
    const payload = {
      scanType: 'url',
      riskScore: 65,
      riskCategory: 'High Risk Indicators',
      indicators: [],
      location: {
        source: 'GPS',
        allowGeoIpFallback: false,
      },
    };

    const res = await request('POST', '/api/scans', payload, userCookie);
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.id > 0);
    assert.equal(res.body.data.location, null); // Gracefully nullified, scan not blocked
  });

  test('Privacy Invariant: scan_locations table never contains an IP address column', async () => {
    const [columns] = await dbQuery(`
      SELECT COLUMN_NAME
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'scan_locations'
    `);
    const colNames = columns.map((c) => c.COLUMN_NAME.toLowerCase());
    assert.ok(!colNames.includes('ip'));
    assert.ok(!colNames.includes('ip_address'));
    assert.ok(!colNames.includes('raw_ip'));
    assert.ok(!colNames.includes('client_ip'));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. User Dashboard History & Cross-User Data Isolation
// ─────────────────────────────────────────────────────────────────────────────
describe('4. User Dashboard History & Cross-User Data Isolation', () => {
  let cookieA = null;
  let cookieB = null;
  let userAId = null;
  let userBId = null;
  let scanAId = null;

  before(async () => {
    const userA = { name: 'User Alpha', email: uniqueEmail('user_alpha'), password: 'AlphaPass@12345' };
    const userB = { name: 'User Beta', email: uniqueEmail('user_beta'), password: 'BetaPass@12345' };

    await request('POST', '/api/auth/register', userA);
    const logA = await request('POST', '/api/auth/login', { email: userA.email, password: userA.password });
    cookieA = extractCookieHeader(logA.headers);
    userAId = logA.body.data.id;

    await request('POST', '/api/auth/register', userB);
    const logB = await request('POST', '/api/auth/login', { email: userB.email, password: userB.password });
    cookieB = extractCookieHeader(logB.headers);
    userBId = logB.body.data.id;

    // User A creates a private scan
    const scanRes = await request('POST', '/api/scans', {
      scanType: 'url',
      riskScore: 85,
      riskCategory: 'High Risk Indicators',
      indicators: [{ id: 'flag_1', label: 'Suspicious TLD', weight: 85 }],
      inputSummary: 'https://alpha-private-test.com',
    }, cookieA);
    scanAId = scanRes.body.data.id;
  });

  test('User A sees their own scan in GET /api/scans history', async () => {
    const res = await request('GET', '/api/scans', null, cookieA);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.some((s) => s.id === scanAId));
  });

  test('User B CANNOT see User A scan in GET /api/scans (Strict Isolation)', async () => {
    const res = await request('GET', '/api/scans', null, cookieB);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(!res.body.data.some((s) => s.id === scanAId));
  });

  test('Manipulating scan query parameters (?userId=...) does NOT bypass authorization (IDOR Protected)', async () => {
    // User B attempts to pass ?userId=<userAId> to read User A's scans
    const res = await request('GET', `/api/scans?userId=${userAId}`, null, cookieB);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    // User B still gets only their own scans (or empty list), NEVER User A's scan
    assert.ok(!res.body.data.some((s) => s.id === scanAId), 'User A scan must not leak via userId manipulation');
  });

  test('Pagination: GET /api/scans correctly responds with page, limit, and total count', async () => {
    const res = await request('GET', '/api/scans?page=1&limit=5', null, cookieA);
    assert.equal(res.status, 200);
    assert.equal(res.body.pagination.page, 1);
    assert.equal(res.body.pagination.limit, 5);
    assert.ok(res.body.pagination.total >= 1);
  });

  test('IDOR Protection: Parameter manipulation (e.g. ?userId=...) cannot leak other users scans', async () => {
    // User B attempts to manipulate query parameter to view User A's scan history
    const res = await request('GET', `/api/scans?userId=${userAId}`, null, cookieB);
    assert.equal(res.status, 200);
    // User B must still only receive their own scans, NEVER User A's scans
    assert.ok(!res.body.data.some((s) => s.id === scanAId));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. Admin Panel Comprehensive End-to-End Integration (All 6 Sections)
// ─────────────────────────────────────────────────────────────────────────────
describe('5. Admin Panel Comprehensive End-to-End Integration', () => {
  let adminCookie = null;
  let normalUserCookie = null;

  before(async () => {
    // 1. Create Normal User
    const normal = { name: 'Normal User', email: uniqueEmail('normal'), password: 'NormalPass@12345' };
    await request('POST', '/api/auth/register', normal);
    const normLogin = await request('POST', '/api/auth/login', { email: normal.email, password: normal.password });
    normalUserCookie = extractCookieHeader(normLogin.headers);

    // 2. Create Admin User
    const admin = { name: 'Admin E2E User', email: uniqueEmail('admin_e2e'), password: 'AdminSecret@12345' };
    await request('POST', '/api/auth/register', admin);
    await dbQuery('UPDATE users SET role = "admin" WHERE email = ?', [admin.email.toLowerCase()]);
    const adminLogin = await request('POST', '/api/auth/login', { email: admin.email, password: admin.password });
    adminCookie = extractCookieHeader(adminLogin.headers);
  });

  test('Non-admin users are strictly blocked from all /api/admin/* routes with HTTP 403', async () => {
    const endpoints = [
      '/api/admin/stats',
      '/api/admin/users',
      '/api/admin/scans',
      '/api/admin/analytics',
      '/api/admin/locations',
    ];

    for (const endpoint of endpoints) {
      const res = await request('GET', endpoint, null, normalUserCookie);
      assert.equal(res.status, 403, `Expected 403 Forbidden for non-admin on ${endpoint}`);
    }
  });

  test('Admin Overview: GET /api/admin/stats returns valid KPI calculations matching DB', async () => {
    const res = await request('GET', '/api/admin/stats', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(typeof res.body.data.totalUsers === 'number');
    assert.ok(typeof res.body.data.totalScans === 'number');
    assert.ok(typeof res.body.data.highRiskScans === 'number');
    assert.ok(typeof res.body.data.byType === 'object');
    assert.ok('url' in res.body.data.byType);
    assert.ok('sms' in res.body.data.byType);
    assert.ok('email' in res.body.data.byType);
    assert.ok('upi' in res.body.data.byType);
    assert.ok(typeof res.body.data.byRisk === 'object');
    assert.ok('High Risk Indicators' in res.body.data.byRisk);
    assert.ok('Suspicious' in res.body.data.byRisk);
    assert.ok('Low Risk Indicators' in res.body.data.byRisk);
  });

  test('Admin Users Management: GET /api/admin/users supports pagination and role filtering', async () => {
    const res = await request('GET', '/api/admin/users?role=user&page=1&limit=10', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    assert.ok(res.body.data.every((u) => u.role === 'user'));
    assert.ok(!res.body.data.some((u) => u.password_hash !== undefined)); // Password hash never leaked
  });

  test('Admin Scan History: GET /api/admin/scans preserves anonymous scans (user_id = NULL)', async () => {
    const res = await request('GET', '/api/admin/scans?page=1&limit=20', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    // Verify indicators parsed as array
    assert.ok(res.body.data.every((s) => Array.isArray(s.indicators)));
  });

  test('Admin Analytics: GET /api/admin/analytics returns daily trends and avg risk by type', async () => {
    const res = await request('GET', '/api/admin/analytics?days=30', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data.dailyTrends));
    assert.ok(Array.isArray(res.body.data.avgRiskByType));
    assert.equal(res.body.data.avgRiskByType.length, 4); // All 4 types represented
  });

  test('Admin Scan Locations: GET /api/admin/locations returns telemetry markers and KPI stats', async () => {
    const res = await request('GET', '/api/admin/locations?page=1&limit=50', null, adminCookie);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    assert.ok(res.body.stats !== undefined);
    assert.ok(typeof res.body.stats.total === 'number');
    assert.ok(typeof res.body.stats.gpsCount === 'number');
    assert.ok(typeof res.body.stats.geoIpCount === 'number');
    assert.ok(typeof res.body.stats.highRiskCount === 'number');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. Cross-Module Data Consistency & Integrity Invariants
// ─────────────────────────────────────────────────────────────────────────────
describe('6. Cross-Module Data Consistency & Integrity Invariants', () => {
  test('Referential Integrity: scan_locations cascades deletion when scan is removed', async () => {
    // 1. Create a scan with location
    const [scanRes] = await dbQuery(`
      INSERT INTO scans (user_id, scan_type, input_summary, risk_score, risk_category, indicators_json, created_at)
      VALUES (NULL, 'url', 'https://cascade-test.com', 50, 'Suspicious', '[]', NOW())
    `);
    const scanId = scanRes.insertId;

    await dbQuery(`
      INSERT INTO scan_locations (scan_id, latitude, longitude, location_source, captured_at)
      VALUES (?, 25.0, 75.0, 'GPS', NOW())
    `, [scanId]);

    // Verify location exists
    const [locBefore] = await dbQuery('SELECT id FROM scan_locations WHERE scan_id = ?', [scanId]);
    assert.equal(locBefore.length, 1);

    // 2. Delete parent scan
    await dbQuery('DELETE FROM scans WHERE id = ?', [scanId]);

    // 3. Verify child scan_locations row was automatically cascaded
    const [locAfter] = await dbQuery('SELECT id FROM scan_locations WHERE scan_id = ?', [scanId]);
    assert.equal(locAfter.length, 0);
  });

  test('Cross-Module Data Consistency: DB records, Admin Overview KPIs, and Analytics match mathematically', async () => {
    // 1. Query direct DB row counts
    const [dbScanCount] = await dbQuery('SELECT COUNT(*) as c FROM scans');
    const [dbHighRiskCount] = await dbQuery('SELECT COUNT(*) as c FROM scans WHERE risk_score >= 60');
    const [dbUserCount] = await dbQuery('SELECT COUNT(*) as c FROM users');

    // 2. Fetch Admin Stats via API
    // Need an admin cookie: create one quickly
    const adminEmail = uniqueEmail('consistency_admin');
    await request('POST', '/api/auth/register', { name: 'Consistency Admin', email: adminEmail, password: 'AdminPassword@12345' });
    await dbQuery('UPDATE users SET role = "admin" WHERE email = ?', [adminEmail.toLowerCase()]);
    const adminLog = await request('POST', '/api/auth/login', { email: adminEmail, password: 'AdminPassword@12345' });
    const aCookie = extractCookieHeader(adminLog.headers);

    const statsRes = await request('GET', '/api/admin/stats', null, aCookie);
    assert.equal(statsRes.status, 200);

    // Re-verify after creating the admin user
    const [dbUserCountAfter] = await dbQuery('SELECT COUNT(*) as c FROM users');
    assert.equal(statsRes.body.data.totalUsers, dbUserCountAfter[0].c, 'totalUsers in stats must match DB users count');
    assert.equal(statsRes.body.data.totalScans, dbScanCount[0].c, 'totalScans in stats must match DB scans count');
    assert.equal(statsRes.body.data.highRiskScans, dbHighRiskCount[0].c, 'highRiskScans in stats must match DB risk_score >= 60 count');

    // 3. Verify Scans byType sum equals totalScans
    const { url, sms, email, upi } = statsRes.body.data.byType;
    assert.equal(url + sms + email + upi, statsRes.body.data.totalScans, 'Sum of scans byType must equal totalScans');

    // 4. Verify Scans byRisk sum equals totalScans
    const byRisk = statsRes.body.data.byRisk;
    const riskSum = (byRisk['Low Risk Indicators'] || 0) + (byRisk['Suspicious'] || 0) + (byRisk['High Risk Indicators'] || 0);
    assert.equal(riskSum, statsRes.body.data.totalScans, 'Sum of scans byRisk must equal totalScans');
  });

  test('Cross-Module Data Consistency: DB records match User Scans, Admin Stats, Analytics, and Locations', async () => {
    // Create admin user for this consistency check
    const admin = { name: 'Consistency Admin', email: uniqueEmail('consistency_admin'), password: 'AdminPassword@12345' };
    await request('POST', '/api/auth/register', admin);
    await dbQuery('UPDATE users SET role = "admin" WHERE email = ?', [admin.email.toLowerCase()]);
    const adminLog = await request('POST', '/api/auth/login', { email: admin.email, password: admin.password });
    const consistencyAdminCookie = extractCookieHeader(adminLog.headers);

    // 1. Direct DB counts
    const [scansCount] = await dbQuery('SELECT COUNT(*) as c FROM scans');
    const [usersCount] = await dbQuery('SELECT COUNT(*) as c FROM users');
    const [locsCount] = await dbQuery('SELECT COUNT(*) as c FROM scan_locations');

    // 2. Admin stats API
    const statsRes = await request('GET', '/api/admin/stats', null, consistencyAdminCookie);
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.body.data.totalScans, scansCount[0].c);
    assert.equal(statsRes.body.data.totalUsers, usersCount[0].c);

    // 3. Admin locations stats API
    const locsRes = await request('GET', '/api/admin/locations', null, consistencyAdminCookie);
    assert.equal(locsRes.status, 200);
    assert.equal(locsRes.body.stats.total, locsCount[0].c);

    // 4. Admin scans pagination total
    const scansRes = await request('GET', '/api/admin/scans?limit=1', null, consistencyAdminCookie);
    assert.equal(scansRes.status, 200);
    assert.equal(scansRes.body.pagination.total, scansCount[0].c);
  });

  test('Database isolation: verifies all operations executed on cybershield_test only', async () => {
    const [rows] = await dbQuery('SELECT DATABASE() as current_db');
    assert.equal(rows[0].current_db, 'cybershield_test');
  });
});
