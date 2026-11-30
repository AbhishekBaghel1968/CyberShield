/**
 * CyberShield — Fraud Incidents & Reported Fraud Location Tests
 *
 * Strictly isolated to `cybershield_test` via testDbHelper.
 * Verifies:
 *  - Authentication requirement on POST/GET /api/incidents (401 when unauthenticated)
 *  - Validation & safe defaults (`verification_status = 'USER_REPORTED_UNVERIFIED'`)
 *  - IDOR prevention (cannot attach another user's scanId, cannot read another user's report)
 *  - Separation between `fraud_incidents` and `scan_locations`
 *  - Admin authorization and parameterized filtering on GET /api/admin/incidents
 */

'use strict';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { assertDatabaseIsolated, ensureTestDatabaseReady, closeTestDatabase } = require('./testDbHelper');

process.env.NODE_ENV = 'test';
process.env.PORT = '0';

assertDatabaseIsolated();

const app = require('../index');
const User = require('../models/User');
const ScanLocation = require('../models/ScanLocation');
const FraudIncident = require('../models/FraudIncident');
const { resetLimiters } = require('../middleware/rateLimiter');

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
          resolve({ status: res.statusCode, body: JSON.parse(raw), headers: res.headers });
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

function uniqueEmail(prefix = 'inc') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@test.cybershield.local`;
}

describe('Fraud Incident Reporting & Reported Fraud Location Isolation', () => {
  const adminEmail = uniqueEmail('inc_admin');
  const userAEmail = uniqueEmail('inc_usera');
  const userBEmail = uniqueEmail('inc_userb');
  const pw = 'IncidentSecret@123';

  let adminCookie = null;
  let cookieA = null;
  let cookieB = null;
  let adminId = null;
  let userAId = null;
  let userBId = null;
  let scanAId = null;
  let incidentAId = null;

  before(async () => {
    assertDatabaseIsolated();
    await ensureTestDatabaseReady();

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });

    const regAdmin = await request('POST', '/api/auth/register', {
      name: 'Inc Admin',
      email: adminEmail,
      password: pw,
    });
    adminId = regAdmin.body.data.id;
    await User.findByIdAndUpdate(adminId, { role: 'admin' });
    const loginAdmin = await request('POST', '/api/auth/login', { email: adminEmail, password: pw });
    adminCookie = extractCookieHeader(loginAdmin.headers);

    const regA = await request('POST', '/api/auth/register', {
      name: 'Incident User A',
      email: userAEmail,
      password: pw,
    });
    userAId = regA.body.data.id;
    const loginA = await request('POST', '/api/auth/login', { email: userAEmail, password: pw });
    cookieA = extractCookieHeader(loginA.headers);

    const regB = await request('POST', '/api/auth/register', {
      name: 'Incident User B',
      email: userBEmail,
      password: pw,
    });
    userBId = regB.body.data.id;
    const loginB = await request('POST', '/api/auth/login', { email: userBEmail, password: pw });
    cookieB = extractCookieHeader(loginB.headers);

    // User A submits one GPS-verified scan
    const scanRes = await request(
      'POST',
      '/api/scans',
      {
        scanType: 'url',
        riskScore: 85,
        riskCategory: 'High Risk Indicators',
        indicators: [{ id: 'fake_login', label: 'Fake banking URL', weight: 50 }],
        inputSummary: 'http://fake-bank.example.xyz',
        requireGps: true,
        location: {
          consentGiven: true,
          freshCapture: true,
          source: 'GPS',
          latitude: 12.9716,
          longitude: 77.5946,
          accuracy: 10,
          city: 'Bengaluru',
          state: 'Karnataka',
          country: 'India',
        },
      },
      cookieA
    );
    assert.equal(scanRes.status, 201);
    scanAId = scanRes.body.data.id;
  });

  after(async () => {
    if (server && server.close) {
      await new Promise((resolve) => server.close(resolve));
    }
    try {
      const ids = [adminId, userAId, userBId].filter(Boolean);
      if (ids.length > 0) {
        await FraudIncident.deleteMany({ userId: { $in: ids } });
        await User.deleteMany({ _id: { $in: ids } });
      }
    } catch {
      // ignore cleanup error
    }
    await closeTestDatabase();
  });

  beforeEach(() => {
    resetLimiters();
  });

  test('Rejects unauthenticated GET and POST /api/incidents with HTTP 401', async () => {
    const getRes = await request('GET', '/api/incidents');
    assert.equal(getRes.status, 401);

    const postRes = await request('POST', '/api/incidents', {
      incidentDate: '2026-11-30',
      fraudCategory: 'Phishing URL',
      description: 'Received suspicious bank KYC link.',
    });
    assert.equal(postRes.status, 401);
  });

  test('Creates separate fraud incident report for User A with USER_REPORTED_UNVERIFIED status', async () => {
    const res = await request(
      'POST',
      '/api/incidents',
      {
        scanId: scanAId,
        incidentCity: 'Jaipur',
        incidentState: 'Rajasthan',
        incidentCountry: 'India',
        approxLatitude: 26.9124,
        approxLongitude: 75.7873,
        incidentDate: '2026-11-29',
        fraudCategory: 'Phishing URL',
        transactionRef: 'SMS-HDR-441',
        description: 'Scammer sent SMS impersonating bank KYC update from different state.',
        verificationStatus: 'REVIEWED', // Attempted override must be ignored
      },
      cookieA
    );

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.verificationStatus, 'USER_REPORTED_UNVERIFIED');
    assert.equal(res.body.data.verificationLabel, 'Reported by user — not independently verified');
    assert.equal(res.body.data.incidentCity, 'Jaipur');
    assert.equal(res.body.data.scanId, scanAId);
    incidentAId = res.body.data.id;

    // Confirm scan_locations still retains Bengaluru (Scan Location), NOT overwritten by Jaipur (Reported Fraud Location)
    const scanLocRows = await ScanLocation.find({ scanId: scanAId }).lean();
    assert.equal(scanLocRows.length, 1);
    assert.equal(scanLocRows[0].city, 'Bengaluru');
  });

  test('IDOR protection: User B cannot link User A scanId or view User A fraud incident', async () => {
    const spoofRes = await request(
      'POST',
      '/api/incidents',
      {
        scanId: scanAId,
        incidentCity: 'Delhi',
        incidentDate: '2026-11-30',
        fraudCategory: 'UPI / Payment Fraud',
        description: 'Attempting to attach someone else scan ID.',
      },
      cookieB
    );
    assert.equal(spoofRes.status, 404);

    const listB = await request('GET', '/api/incidents', null, cookieB);
    assert.equal(listB.status, 200);
    assert.ok(!listB.body.data.some((inc) => inc.id === incidentAId));

    const getB = await request('GET', `/api/incidents/${incidentAId}`, null, cookieB);
    assert.equal(getB.status, 404);
  });

  test('GET /api/admin/incidents enforces admin role and filters Reported Fraud Locations without mixing datasets', async () => {
    const unauthRes = await request('GET', '/api/admin/incidents');
    assert.equal(unauthRes.status, 401);

    const userRes = await request('GET', '/api/admin/incidents', null, cookieA);
    assert.equal(userRes.status, 403);

    const adminRes = await request(
      'GET',
      '/api/admin/incidents?city=Jaipur&fraudCategory=Phishing%20URL',
      null,
      adminCookie
    );
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.success, true);
    const match = adminRes.body.data.find((i) => i.id === incidentAId);
    assert.ok(match, 'Expected reported incident in admin results');
    assert.equal(match.locationType, 'REPORTED_FRAUD_LOCATION');
    assert.equal(match.incidentCity, 'Jaipur');
    assert.equal(match.linkedScanLocation.city, 'Bengaluru');
  });
});

