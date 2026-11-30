/**
 * CyberShield Phase 5.5 — Geolocation & Telemetry Integration Tests
 *
 * Uses Node.js built-in test runner (node --test).
 * Strictly isolated to `cybershield_test` via testDbHelper.
 *
 * Test Suites:
 *  1. geoIpService Unit Tests
 *     - isPrivateOrReservedIp detection (loopback, 10.x, 192.168.x, 172.16.x, IPv6, invalid)
 *     - getClientIp header extraction and ::ffff: stripping
 *     - resolveGeoIp private IP fallback behavior
 *  2. POST /api/scans — Location Collection & Validation
 *     - Primary GPS telemetry capture (latitude, longitude, accuracy)
 *     - Geo-IP fallback telemetry capture (allowGeoIpFallback: true)
 *     - User opt-out / skipped telemetry (no row inserted into scan_locations)
 *     - Coordinate range validation (latitude [-90, 90], longitude [-180, 180])
 *     - Negative accuracy rejection
 *     - Invalid location.source rejection
 *  3. GET /api/admin/locations — Authorization, Aggregations & Query Filters
 *     - Missing token → 401
 *     - Regular user → 403
 *     - Admin user → 200 with data, stats, pagination
 *     - Filter by source=GPS
 *     - Filter by source=GEO_IP
 *     - Filter by riskCategory
 *     - Filter by period (24h)
 *     - Pagination enforcement (page, limit)
 *  4. Data Privacy & Leak Prevention
 *     - Regular user GET /api/scans endpoint does NOT leak coordinates
 *     - Raw IP addresses are NEVER stored in scan_locations
 */

'use strict';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');

const { assertDatabaseIsolated, ensureTestDatabaseReady, closeTestDatabase } = require('./testDbHelper');

process.env.NODE_ENV = 'test';
process.env.PORT = '0';

assertDatabaseIsolated();

const app = require('../index');
const User = require('../models/User');
const ScanLocation = require('../models/ScanLocation');
const { resetLimiters } = require('../middleware/rateLimiter');
const { isPrivateOrReservedIp, getClientIp, resolveGeoIp } = require('../services/geoIpService');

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

function uniqueEmail(prefix = 'loctest') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@test.cybershield.local`;
}

// ── Shared test state ───────────────────────────────────────────────────────

const adminEmail = uniqueEmail('admin_loc');
const adminPassword = 'AdminLocSecret@123';
const userEmail = uniqueEmail('user_loc');
const userPassword = 'UserLocSecret@123';

let adminCookie = null;
let userCookie = null;
let adminUserId = null;
let normalUserId = null;

describe('Phase 5.5 — Geolocation & Telemetry Endpoints', () => {
  before(async () => {
    assertDatabaseIsolated();
    await ensureTestDatabaseReady();

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });

    // 1. Register and promote admin user
    const regAdminRes = await request('POST', '/api/auth/register', {
      name: 'Location Admin',
      email: adminEmail,
      password: adminPassword,
    });
    assert.equal(regAdminRes.status, 201);
    adminUserId = regAdminRes.body.data.id;

    await User.findByIdAndUpdate(adminUserId, { role: 'admin' });

    const loginAdminRes = await request('POST', '/api/auth/login', {
      email: adminEmail,
      password: adminPassword,
    });
    assert.equal(loginAdminRes.status, 200);
    adminCookie = extractCookieHeader(loginAdminRes.headers);

    // 2. Register normal user
    const regUserRes = await request('POST', '/api/auth/register', {
      name: 'Normal User',
      email: userEmail,
      password: userPassword,
    });
    assert.equal(regUserRes.status, 201);
    normalUserId = regUserRes.body.data.id;

    const loginUserRes = await request('POST', '/api/auth/login', {
      email: userEmail,
      password: userPassword,
    });
    assert.equal(loginUserRes.status, 200);
    userCookie = extractCookieHeader(loginUserRes.headers);
  });

  after(async () => {
    if (server && server.close) {
      await new Promise((resolve) => server.close(resolve));
    }
    // Clean up created test accounts in test DB
    try {
      const ids = [adminUserId, normalUserId].filter(Boolean);
      if (ids.length > 0) {
        await User.deleteMany({ _id: { $in: ids } });
      }
    } catch {
      // Ignore cleanup error
    }
    await closeTestDatabase();
  });

  beforeEach(() => {
    resetLimiters();
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 1. geoIpService Unit Tests
  // ──────────────────────────────────────────────────────────────────────────

  describe('1. geoIpService Unit Tests', () => {
    test('isPrivateOrReservedIp correctly identifies private & loopback addresses', () => {
      assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
      assert.equal(isPrivateOrReservedIp('10.0.1.20'), true);
      assert.equal(isPrivateOrReservedIp('192.168.0.100'), true);
      assert.equal(isPrivateOrReservedIp('172.16.5.4'), true);
      assert.equal(isPrivateOrReservedIp('172.31.255.255'), true);
      assert.equal(isPrivateOrReservedIp('::1'), true);
      assert.equal(isPrivateOrReservedIp('fe80::1'), true);
      assert.equal(isPrivateOrReservedIp(''), true);
      assert.equal(isPrivateOrReservedIp(null), true);

      // Public routable IPs must return false
      assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
      assert.equal(isPrivateOrReservedIp('1.1.1.1'), false);
      assert.equal(isPrivateOrReservedIp('142.250.190.46'), false);
    });

    test('getClientIp strips IPv6 ::ffff: prefix and respects x-forwarded-for', () => {
      const mockReqForwarded = {
        headers: { 'x-forwarded-for': '::ffff:203.0.113.195, 10.0.0.1' },
        socket: { remoteAddress: '127.0.0.1' },
      };
      assert.equal(getClientIp(mockReqForwarded), '203.0.113.195');

      const mockReqDirect = {
        headers: {},
        socket: { remoteAddress: '::ffff:192.168.1.5' },
      };
      assert.equal(getClientIp(mockReqDirect), '192.168.1.5');
    });

    test('resolveGeoIp returns safe fallback for local private IP without external requests', async () => {
      const fallback = await resolveGeoIp('127.0.0.1');
      assert.ok(fallback);
      assert.equal(fallback.location_source, 'GEO_IP');
      assert.equal(typeof fallback.latitude, 'number');
      assert.equal(typeof fallback.longitude, 'number');
      assert.ok(fallback.city);
      assert.ok(fallback.country);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 2. POST /api/scans — Location Collection & Validation
  // ──────────────────────────────────────────────────────────────────────────

  describe('2. POST /api/scans — Location Collection & Validation', () => {
    test('Persists scan with GPS coordinates in scan_locations', async () => {
      const payload = {
        scanType: 'url',
        riskScore: 88,
        riskCategory: 'High Risk Indicators',
        indicators: [{ id: 'ip_host', label: 'Raw IP address host', weight: 40 }],
        inputSummary: 'http://192.168.1.1/login',
        location: {
          consentGiven: true,
          source: 'GPS',
          latitude: 28.6139,
          longitude: 77.2090,
          accuracy: 14.5,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 201);
      assert.ok(res.body.data?.id);
      const scanId = res.body.data.id;

      // Verify row in scan_locations
      const locRows = await ScanLocation.find({ scanId }).lean();
      assert.equal(locRows.length, 1);
      assert.equal(locRows[0].locationSource, 'GPS');
      assert.equal(Number(locRows[0].latitude).toFixed(4), '28.6139');
      assert.equal(Number(locRows[0].longitude).toFixed(4), '77.2090');
      assert.equal(Math.round(locRows[0].accuracyMeters), 15);
    });

    test('Persists scan with Geo-IP fallback when consentGiven: true and allowGeoIpFallback: true', async () => {
      const payload = {
        scanType: 'sms',
        riskScore: 65,
        riskCategory: 'High Risk Indicators',
        indicators: [{ id: 'urgent_call', label: 'Urgent action required', weight: 35 }],
        inputSummary: 'Urgent: Verify banking credentials',
        location: {
          consentGiven: true,
          allowGeoIpFallback: true,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 201);
      assert.ok(res.body.data?.id);
      const scanId = res.body.data.id;

      // Verify row in scan_locations
      const locRows = await ScanLocation.find({ scanId }).lean();
      assert.equal(locRows.length, 1);
      assert.equal(locRows[0].locationSource, 'GEO_IP');
      assert.ok(locRows[0].city);
      assert.ok(locRows[0].country);
    });

    test('Forged payload rejection: allowGeoIpFallback alone without consent does NOT collect location', async () => {
      const payload = {
        scanType: 'sms',
        riskScore: 50,
        riskCategory: 'Suspicious',
        indicators: [],
        inputSummary: 'Forged fallback test without consent',
        location: {
          // allowGeoIpFallback: true ALONE without consentGiven
          allowGeoIpFallback: true,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 201);
      assert.ok(res.body.data?.id);
      const scanId = res.body.data.id;

      // Location MUST NOT be collected without explicit consent
      const locRows = await ScanLocation.find({ scanId }).lean();
      assert.equal(locRows.length, 0, 'No location record must be created when consent is omitted');
    });

    test('Denied consent rejection: consentGiven: false prevents Geo-IP collection even if allowGeoIpFallback is true', async () => {
      const payload = {
        scanType: 'url',
        riskScore: 30,
        riskCategory: 'Suspicious',
        indicators: [],
        inputSummary: 'Denied consent fallback test',
        location: {
          consentGiven: false,
          allowGeoIpFallback: true,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 201);
      const scanId = res.body.data.id;

      const locRows = await ScanLocation.find({ scanId }).lean();
      assert.equal(locRows.length, 0, 'No location record must be created when consent is false');
    });

    test('Denied consent rejection: consentGiven: false prevents GPS collection even if coordinates provided', async () => {
      const payload = {
        scanType: 'url',
        riskScore: 25,
        riskCategory: 'Low Risk Indicators',
        indicators: [],
        inputSummary: 'Denied consent GPS test',
        location: {
          consentGiven: false,
          source: 'GPS',
          latitude: 28.6139,
          longitude: 77.2090,
          accuracy: 10,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 201);
      const scanId = res.body.data.id;

      const locRows = await ScanLocation.find({ scanId }).lean();
      assert.equal(locRows.length, 0, 'No GPS record must be created when consent is explicitly false');
    });

    test('Does not create scan_locations row when user opts out / skips location', async () => {
      const payload = {
        scanType: 'email',
        riskScore: 15,
        riskCategory: 'Low Risk Indicators',
        indicators: [],
        inputSummary: 'support@officialbank.com',
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 201);
      assert.ok(res.body.data?.id);
      const scanId = res.body.data.id;

      const locRows = await ScanLocation.find({ scanId }).lean();
      assert.equal(locRows.length, 0);
    });

    test('Rejects invalid latitude (> 90) with HTTP 422', async () => {
      const payload = {
        scanType: 'url',
        riskScore: 20,
        riskCategory: 'Low Risk Indicators',
        indicators: [],
        location: {
          source: 'GPS',
          latitude: 95.0,
          longitude: 50.0,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 422);
      assert.equal(res.body.success, false);
    });

    test('Rejects invalid longitude (< -180) with HTTP 422', async () => {
      const payload = {
        scanType: 'url',
        riskScore: 20,
        riskCategory: 'Low Risk Indicators',
        indicators: [],
        location: {
          source: 'GPS',
          latitude: 25.0,
          longitude: -195.0,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 422);
      assert.equal(res.body.success, false);
    });

    test('Rejects invalid location.source with HTTP 422', async () => {
      const payload = {
        scanType: 'url',
        riskScore: 20,
        riskCategory: 'Low Risk Indicators',
        indicators: [],
        location: {
          source: 'BLUETOOTH',
          latitude: 25.0,
          longitude: 50.0,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 422);
      assert.equal(res.body.success, false);
    });

    test('Conflicting consent signals fail closed: consentGiven: true with consent: "denied" persists NO location', async () => {
      const payload = {
        scanType: 'url',
        riskScore: 25,
        riskCategory: 'Low Risk Indicators',
        indicators: [],
        location: {
          consentGiven: true,
          consent: 'denied',
          allowGeoIpFallback: true,
          source: 'GPS',
          latitude: 19.0760,
          longitude: 72.8777,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 201);
      const scanId = res.body.data.id;
      const locRows = await ScanLocation.find({ scanId }).lean();
      assert.equal(locRows.length, 0, 'Conflicting consent signals must fail closed with 0 location rows');
    });

    test('Missing consent flags fail closed: coordinates provided without consent are ignored', async () => {
      const payload = {
        scanType: 'url',
        riskScore: 25,
        riskCategory: 'Low Risk Indicators',
        indicators: [],
        location: {
          source: 'GPS',
          latitude: 28.6139,
          longitude: 77.2090,
          accuracy: 15,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 201);
      const scanId = res.body.data.id;
      const locRows = await ScanLocation.find({ scanId }).lean();
      assert.equal(locRows.length, 0, 'Coordinates without consent must be completely ignored');
    });

    test('Denied consent precedence: explicit denial overrides allowGeoIpFallback and coordinates', async () => {
      const payload = {
        scanType: 'sms',
        riskScore: 40,
        riskCategory: 'Medium Risk Indicators',
        indicators: [],
        location: {
          status: 'denied',
          allowGeoIpFallback: true,
          source: 'GPS',
          latitude: 12.9716,
          longitude: 77.5946,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 201);
      const scanId = res.body.data.id;
      const locRows = await ScanLocation.find({ scanId }).lean();
      assert.equal(locRows.length, 0, 'status: "denied" must override all other fields');
    });

    test('Rejects invalid accuracy (< 0) with HTTP 422', async () => {
      const payload = {
        scanType: 'url',
        riskScore: 20,
        riskCategory: 'Low Risk Indicators',
        indicators: [],
        location: {
          source: 'GPS',
          latitude: 25.0,
          longitude: 50.0,
          accuracy: -10,
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 422);
      assert.equal(res.body.success, false);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 3. GET /api/admin/locations — Authorization & Query Filters
  // ──────────────────────────────────────────────────────────────────────────

  describe('3. GET /api/admin/locations — Authorization & Query Filters', () => {
    test('Rejects unauthenticated requests with HTTP 401', async () => {
      const res = await request('GET', '/api/admin/locations');
      assert.equal(res.status, 401);
    });

    test('Rejects non-admin user requests with HTTP 403', async () => {
      const res = await request('GET', '/api/admin/locations', null, userCookie);
      assert.equal(res.status, 403);
    });

    test('Returns 200 OK with locations, stats, and pagination for admin', async () => {
      const res = await request('GET', '/api/admin/locations', null, adminCookie);
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(Array.isArray(res.body.data));
      assert.ok(res.body.stats);
      assert.equal(typeof res.body.stats.total, 'number');
      assert.equal(typeof res.body.stats.gpsCount, 'number');
      assert.equal(typeof res.body.stats.geoIpCount, 'number');
      assert.equal(typeof res.body.stats.highRiskCount, 'number');
      assert.ok(res.body.pagination);
    });

    test('Filters by source=GPS', async () => {
      const res = await request(
        'GET',
        '/api/admin/locations?source=GPS',
        null,
        adminCookie
      );
      assert.equal(res.status, 200);
      res.body.data.forEach((item) => {
        assert.equal(item.source, 'GPS');
      });
    });

    test('Filters by source=GEO_IP', async () => {
      const res = await request(
        'GET',
        '/api/admin/locations?source=GEO_IP',
        null,
        adminCookie
      );
      assert.equal(res.status, 200);
      res.body.data.forEach((item) => {
        assert.equal(item.source, 'GEO_IP');
      });
    });

    test('Filters by period=24h and enforces pagination limit', async () => {
      const res = await request(
        'GET',
        '/api/admin/locations?period=24h&limit=5&page=1',
        null,
        adminCookie
      );
      assert.equal(res.status, 200);
      assert.ok(res.body.data.length <= 5);
      assert.equal(res.body.pagination.limit, 5);
      assert.equal(res.body.pagination.page, 1);
    });

    test('GET /api/admin/scans includes location metadata via LEFT JOIN', async () => {
      const res = await request(
        'GET',
        '/api/admin/scans?limit=10',
        null,
        adminCookie
      );
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body.data));

      // At least one of our created scans should have non-null location
      const scanWithLoc = res.body.data.find((s) => s.location !== null);
      assert.ok(scanWithLoc, 'Expected at least one scan with location metadata');
      assert.ok(['GPS', 'GEO_IP'].includes(scanWithLoc.location.source));
    });

    test('Enforces maximum limit constraint on admin locations query', async () => {
      const res = await request(
        'GET',
        '/api/admin/locations?limit=9999',
        null,
        adminCookie
      );
      assert.equal(res.status, 422, 'Excessive limit parameter must be rejected with 422');
      assert.equal(res.body.success, false);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 4. Data Privacy & Leak Prevention
  // ──────────────────────────────────────────────────────────────────────────

  describe('4. Data Privacy & Leak Prevention', () => {
    test('Regular user GET /api/scans endpoint does NOT leak coordinates', async () => {
      const res = await request('GET', '/api/scans', null, userCookie);
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.body.data));

      res.body.data.forEach((scan) => {
        // User history items should not expose coordinates or raw IP
        assert.equal(scan.latitude, undefined);
        assert.equal(scan.longitude, undefined);
        assert.equal(scan.ip, undefined);
      });
    });

    test('ScanLocation schema never stores raw IP address field', async () => {
      const fieldNames = Object.keys(ScanLocation.schema.paths).map((c) => c.toLowerCase());
      assert.ok(!fieldNames.includes('ip'));
      assert.ok(!fieldNames.includes('ip_address'));
      assert.ok(!fieldNames.includes('client_ip'));
    });

    test('Location error resilience: scan record is safely created even when location is skipped or invalid', async () => {
      const payload = {
        scanType: 'url',
        riskScore: 30,
        riskCategory: 'Low Risk Indicators',
        indicators: [],
        location: {
          consentGiven: false,
          source: 'GPS',
        },
      };

      const res = await request('POST', '/api/scans', payload, userCookie);
      assert.equal(res.status, 201);
      assert.ok(res.body.data.id, 'Scan record must be safely created');
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 5. Mandatory Fresh GPS Policy & Enhanced Location Filters
  // ──────────────────────────────────────────────────────────────────────────

  describe('5. Mandatory Fresh GPS Enforcement & User Own-Scan Location', () => {
    test('Rejects scan with HTTP 400 when requireGps: true and GPS is denied', async () => {
      const res = await request(
        'POST',
        '/api/scans',
        {
          scanType: 'url',
          riskScore: 70,
          riskCategory: 'High Risk Indicators',
          indicators: [],
          requireGps: true,
          location: {
            consentGiven: false,
            gpsDenied: true,
            allowGeoIpFallback: true,
          },
        },
        userCookie
      );
      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
    });

    test('Rejects scan with HTTP 400 when requireGps: true and Geo-IP is sent instead of GPS', async () => {
      const res = await request(
        'POST',
        '/api/scans',
        {
          scanType: 'sms',
          riskScore: 55,
          riskCategory: 'Suspicious',
          indicators: [],
          requireGps: true,
          location: {
            consentGiven: true,
            allowGeoIpFallback: true,
          },
        },
        userCookie
      );
      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
    });

    test('Never substitutes Geo-IP fallback when gpsDenied: true even without requireGps', async () => {
      const res = await request(
        'POST',
        '/api/scans',
        {
          scanType: 'url',
          riskScore: 45,
          riskCategory: 'Suspicious',
          indicators: [],
          location: {
            consent: 'granted',
            gpsDenied: true,
            allowGeoIpFallback: true,
          },
        },
        userCookie
      );
      assert.equal(res.status, 201);
      const locRows = await ScanLocation.find({ scanId: res.body.data.id }).lean();
      assert.equal(locRows.length, 0);
    });

    test('Persists scan with requireGps: true when valid GPS + user_id + city/state/country provided, and user sees own scan.location', async () => {
      const res = await request(
        'POST',
        '/api/scans',
        {
          scanType: 'upi',
          riskScore: 80,
          riskCategory: 'High Risk Indicators',
          indicators: [{ id: 'upi_pin', label: 'Requests UPI PIN to receive', weight: 50 }],
          inputSummary: 'fraudster@ybl',
          requireGps: true,
          location: {
            consentGiven: true,
            freshCapture: true,
            source: 'GPS',
            latitude: 18.5204,
            longitude: 73.8567,
            accuracy: 9,
            city: 'Pune',
            state: 'Maharashtra',
            country: 'India',
            capturedAt: new Date().toISOString(),
          },
        },
        userCookie
      );
      assert.equal(res.status, 201);
      const scanId = res.body.data.id;

      const locRows = await ScanLocation.find({ scanId }).lean();
      assert.equal(locRows.length, 1);
      assert.equal(String(locRows[0].userId), String(normalUserId));
      assert.equal(locRows[0].city, 'Pune');
      assert.equal(locRows[0].state, 'Maharashtra');

      // Regular user GET /api/scans returns attached own location under scan.location while top-level fields remain undefined
      const myScansRes = await request('GET', '/api/scans?limit=20', null, userCookie);
      assert.equal(myScansRes.status, 200);
      const found = myScansRes.body.data.find((s) => s.id === scanId);
      assert.ok(found, 'Expected own scan in GET /api/scans');
      assert.equal(found.latitude, undefined);
      assert.equal(found.longitude, undefined);
      assert.ok(found.location, 'Expected attached location object on own scan');
      assert.equal(found.location.source, 'GPS');
      assert.equal(found.location.city, 'Pune');
      assert.ok(myScansRes.body.summary?.byType);

      // Admin locations city + scanType filter works with parameterized SQL
      const adminFilterRes = await request(
        'GET',
        '/api/admin/locations?city=Pune&scanType=upi',
        null,
        adminCookie
      );
      assert.equal(adminFilterRes.status, 200);
      assert.ok(adminFilterRes.body.data.some((l) => l.scanId === scanId));
    });

    test('HTTP 422 regression: accepts lowercase "granted" and uppercase "GRANTED" location.status while rejecting invalid status with 422', async () => {
      const okRes = await request(
        'POST',
        '/api/scans',
        {
          scanType: 'email',
          riskScore: 60,
          riskCategory: 'High Risk Indicators',
          indicators: [{ id: 'otp', label: 'OTP request', weight: 30 }],
          inputSummary: 'alert@phish-bank.com',
          requireGps: true,
          location: {
            consentGiven: true,
            consent: 'granted',
            status: 'GRANTED',
            source: 'GPS',
            latitude: 28.6139,
            longitude: 77.209,
            accuracy: 10,
            capturedAt: new Date().toISOString(),
          },
        },
        userCookie
      );
      assert.equal(okRes.status, 201);

      const badRes = await request(
        'POST',
        '/api/scans',
        {
          scanType: 'url',
          riskScore: 10,
          riskCategory: 'Low Risk Indicators',
          indicators: [],
          location: {
            consentGiven: true,
            status: 'unknown_status',
            source: 'GPS',
            latitude: 28.6139,
            longitude: 77.209,
          },
        },
        userCookie
      );
      assert.equal(badRes.status, 422);
    });

    test('One-time application consent API: POST /api/auth/consent requires auth, persists consent, and supports revocation', async () => {
      const unauthRes = await request('POST', '/api/auth/consent', { locationConsent: true });
      assert.equal(unauthRes.status, 401);

      const badRes = await request(
        'POST',
        '/api/auth/consent',
        { locationConsent: 'yes' },
        userCookie
      );
      assert.equal(badRes.status, 422);

      const grantRes = await request(
        'POST',
        '/api/auth/consent',
        { locationConsent: true },
        userCookie
      );
      assert.equal(grantRes.status, 200);
      assert.equal(grantRes.body.data.locationConsent, true);

      const meGranted = await request('GET', '/api/auth/me', null, userCookie);
      assert.equal(meGranted.status, 200);
      assert.equal(meGranted.body.data.locationConsent, true);

      const revokeRes = await request(
        'POST',
        '/api/auth/consent',
        { locationConsent: false },
        userCookie
      );
      assert.equal(revokeRes.status, 200);
      assert.equal(revokeRes.body.data.locationConsent, false);

      const meRevoked = await request('GET', '/api/auth/me', null, userCookie);
      assert.equal(meRevoked.status, 200);
      assert.equal(meRevoked.body.data.locationConsent, false);
    });
  });
});
