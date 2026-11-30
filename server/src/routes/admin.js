/**
 * CyberShield Phase 5.2 — Admin Dashboard Router
 *
 * Provides read-only administrative APIs for system monitoring, user management,
 * scan auditing, and threat analytics.
 *
 * Security:
 * - Entire router is guarded by requireAuth and requireAdmin.
 * - Non-admin users receive HTTP 403.
 * - Missing/invalid tokens receive HTTP 401.
 * - Database outages return safe HTTP 503.
 * - password_hash is NEVER selected or exposed.
 * - All SQL queries use parameter placeholders (?).
 * - High-risk threshold: risk_score >= 60 (aligned with CyberShield scoring engine).
 */

'use strict';

const { Router } = require('express');
const { query: checkQuery, validationResult } = require('express-validator');
const { query: dbQuery } = require('../db/connection');
const requireAuth = require('../middleware/requireAuth');
const requireAdmin = require('../middleware/requireAdmin');

const router = Router();

// Guard all admin routes with authentication and administrator authorization
router.use(requireAuth, requireAdmin);

const VALID_SCAN_TYPES = ['url', 'sms', 'email', 'upi'];

// DB unavailability helper — consistent with auth.js & scans.js
const DB_ERRORS = new Set([
  'ECONNREFUSED',
  'ER_ACCESS_DENIED_ERROR',
  'PROTOCOL_CONNECTION_LOST',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENOTFOUND',
]);

function isDbUnavailable(err) {
  return (
    DB_ERRORS.has(err.code) ||
    err.errno === -4078 ||
    err.code === 'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR'
  );
}

/**
 * Maps a numerical risk score (0-100) to CyberShield's canonical threat tiers:
 * 0–29: Low Risk Indicators, 30–59: Suspicious, 60–100: High Risk Indicators.
 */
function scoreToCategory(score, fallback) {
  if (typeof score === 'number' && !Number.isNaN(score)) {
    if (score >= 60) return 'High Risk Indicators';
    if (score >= 30) return 'Suspicious';
    return 'Low Risk Indicators';
  }
  return fallback || 'Low Risk Indicators';
}

/**
 * Safely parses indicators_json from JSON string, array, or object.
 */
function parseIndicators(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

// ── 1. GET /api/admin/stats ──────────────────────────────────────────────────

router.get('/stats', async (req, res, next) => {
  try {
    // Execute all 4 independent aggregations concurrently in parallel
    const [
      [userRows],
      [scanRows],
      [typeRows],
      [riskRows],
    ] = await Promise.all([
      dbQuery('SELECT COUNT(*) AS total_users FROM users'),
      dbQuery(`
        SELECT
          COUNT(*) AS total_scans,
          COALESCE(SUM(CASE WHEN risk_score >= 60 THEN 1 ELSE 0 END), 0) AS high_risk_scans,
          COALESCE(SUM(CASE WHEN created_at >= NOW() - INTERVAL 24 HOUR THEN 1 ELSE 0 END), 0) AS scans_24h
        FROM scans
      `),
      dbQuery(`
        SELECT scan_type, COUNT(*) AS count
        FROM scans
        GROUP BY scan_type
      `),
      dbQuery(`
        SELECT
          CASE
            WHEN risk_score >= 60 THEN 'High Risk Indicators'
            WHEN risk_score >= 30 THEN 'Suspicious'
            ELSE 'Low Risk Indicators'
          END AS risk_tier,
          COUNT(*) AS count
        FROM scans
        GROUP BY risk_tier
      `),
    ]);

    const totalUsers = Number(userRows[0]?.total_users ?? 0);
    const totalScans = Number(scanRows[0]?.total_scans ?? 0);
    const highRiskScans = Number(scanRows[0]?.high_risk_scans ?? 0);
    const scansLast24h = Number(scanRows[0]?.scans_24h ?? 0);

    const byType = { url: 0, sms: 0, email: 0, upi: 0 };
    for (const row of typeRows) {
      if (row.scan_type in byType) {
        byType[row.scan_type] = Number(row.count ?? 0);
      }
    }

    const byRisk = {
      'Low Risk Indicators': 0,
      'Suspicious': 0,
      'High Risk Indicators': 0,
    };
    for (const row of riskRows) {
      if (row.risk_tier in byRisk) {
        byRisk[row.risk_tier] = Number(row.count ?? 0);
      }
    }

    return res.json({
      success: true,
      data: {
        totalUsers,
        totalScans,
        highRiskScans,
        scansLast24h,
        byType,
        byRisk,
      },
    });
  } catch (err) {
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Please try again shortly.',
      });
    }
    return next(err);
  }
});

// ── 2. GET /api/admin/users ──────────────────────────────────────────────────

const listUsersValidators = [
  checkQuery('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),

  checkQuery('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),

  checkQuery('search')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 120 })
    .withMessage('search must be at most 120 characters'),

  checkQuery('role')
    .optional()
    .isIn(['user', 'admin'])
    .withMessage("role must be 'user' or 'admin'"),
];

router.get('/users', listUsersValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const page = Math.max(1, parseInt(req.query.page ?? '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '20', 10)));
  const offset = (page - 1) * limit;

  const search = req.query.search ? req.query.search.trim() : null;
  const roleFilter = req.query.role ? req.query.role.trim() : null;

  try {
    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(u.name LIKE ? OR u.email LIKE ?)');
      const wildcard = `%${search}%`;
      params.push(wildcard, wildcard);
    }

    if (roleFilter) {
      conditions.push('u.role = ?');
      params.push(roleFilter);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const listParams = [...params, limit, offset];

    // Execute count and paginated query in parallel
    const [[countRows], [rows]] = await Promise.all([
      dbQuery(`SELECT COUNT(*) AS total FROM users u ${whereClause}`, params),
      dbQuery(
        `SELECT
           u.id,
           u.name,
           u.email,
           u.role,
           u.created_at,
           COUNT(s.id) AS scan_count
         FROM users u
         LEFT JOIN scans s ON s.user_id = u.id
         ${whereClause}
         GROUP BY u.id, u.name, u.email, u.role, u.created_at
         ORDER BY u.created_at DESC, u.id DESC
         LIMIT ? OFFSET ?`,
        listParams
      ),
    ]);

    const total = Number(countRows[0]?.total ?? 0);

    return res.json({
      success: true,
      data: rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.created_at,
        scanCount: Number(u.scan_count ?? 0),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Please try again shortly.',
      });
    }
    return next(err);
  }
});

// ── 3. GET /api/admin/scans ──────────────────────────────────────────────────

const listAdminScansValidators = [
  checkQuery('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),

  checkQuery('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),

  checkQuery('scanType')
    .optional()
    .isIn(VALID_SCAN_TYPES)
    .withMessage(`scanType must be one of: ${VALID_SCAN_TYPES.join(', ')}`),

  checkQuery('riskCategory')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 50 })
    .withMessage('riskCategory must be at most 50 characters'),

  checkQuery('userId')
    .optional()
    .isInt({ min: 1 })
    .withMessage('userId must be a positive integer'),

  checkQuery('period')
    .optional()
    .isIn(['24h', '7d', '30d'])
    .withMessage('period must be one of: 24h, 7d, 30d'),
];

router.get('/scans', listAdminScansValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const page = Math.max(1, parseInt(req.query.page ?? '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '20', 10)));
  const offset = (page - 1) * limit;

  const scanType = req.query.scanType ?? null;
  const riskCategory = req.query.riskCategory ? req.query.riskCategory.trim() : null;
  const userId = req.query.userId ? parseInt(req.query.userId, 10) : null;
  const period = req.query.period ? req.query.period.trim() : null;

  try {
    const conditions = [];
    const params = [];

    if (scanType) {
      conditions.push('s.scan_type = ?');
      params.push(scanType);
    }

    if (riskCategory) {
      conditions.push(`(
        CASE
          WHEN s.risk_score IS NOT NULL AND s.risk_score >= 60 THEN 'High Risk Indicators'
          WHEN s.risk_score IS NOT NULL AND s.risk_score >= 30 THEN 'Suspicious'
          WHEN s.risk_score IS NOT NULL THEN 'Low Risk Indicators'
          ELSE s.risk_category
        END = ?
      )`);
      params.push(riskCategory);
    }

    if (userId) {
      conditions.push('s.user_id = ?');
      params.push(userId);
    }

    if (period === '24h') {
      conditions.push('s.created_at >= NOW() - INTERVAL 24 HOUR');
    } else if (period === '7d') {
      conditions.push('s.created_at >= NOW() - INTERVAL 7 DAY');
    } else if (period === '30d') {
      conditions.push('s.created_at >= NOW() - INTERVAL 30 DAY');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const listParams = [...params, limit, offset];

    // Execute count and paginated query in parallel
    const [[countRows], [rows]] = await Promise.all([
      dbQuery(`SELECT COUNT(*) AS total FROM scans s ${whereClause}`, params),
      dbQuery(
        `SELECT
           s.id,
           s.user_id,
           u.name AS user_name,
           u.email AS user_email,
           s.scan_type,
           s.input_summary,
           s.risk_score,
           s.risk_category,
           s.indicators_json,
           s.created_at,
           loc.id AS loc_id,
           loc.location_source,
           loc.latitude,
           loc.longitude,
           loc.accuracy_meters,
           loc.city,
           loc.region,
           loc.country,
           loc.country_code,
           loc.captured_at AS loc_captured_at
         FROM scans s
         LEFT JOIN users u ON s.user_id = u.id
         LEFT JOIN scan_locations loc ON s.id = loc.scan_id
         ${whereClause}
         ORDER BY s.created_at DESC, s.id DESC
         LIMIT ? OFFSET ?`,
        listParams
      ),
    ]);

    const total = Number(countRows[0]?.total ?? 0);

    return res.json({
      success: true,
      data: rows.map((s) => ({
        id: s.id,
        userId: s.user_id,
        userName: s.user_name ?? null,
        userEmail: s.user_email ?? null,
        scanType: s.scan_type,
        inputSummary: s.input_summary,
        riskScore: s.risk_score,
        riskCategory: scoreToCategory(s.risk_score, s.risk_category),
        indicators: parseIndicators(s.indicators_json),
        createdAt: s.created_at,
        location: s.loc_id
          ? {
              id: s.loc_id,
              source: s.location_source,
              latitude: s.latitude != null ? Number(s.latitude) : null,
              longitude: s.longitude != null ? Number(s.longitude) : null,
              accuracyMeters: s.accuracy_meters != null ? Number(s.accuracy_meters) : null,
              city: s.city ?? null,
              region: s.region ?? null,
              country: s.country ?? null,
              countryCode: s.country_code ?? null,
              capturedAt: s.loc_captured_at,
            }
          : null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Please try again shortly.',
      });
    }
    return next(err);
  }
});

// ── 4. GET /api/admin/analytics ──────────────────────────────────────────────

const analyticsValidators = [
  checkQuery('days')
    .optional()
    .isInt({ min: 1, max: 90 })
    .withMessage('days must be an integer between 1 and 90'),
];

router.get('/analytics', analyticsValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const days = Math.min(90, Math.max(1, parseInt(req.query.days ?? '30', 10)));

  try {
    // Execute all 3 period analytics queries concurrently in parallel
    const [
      [dailyRows],
      [periodRows],
      [avgRows],
    ] = await Promise.all([
      dbQuery(
        `SELECT
           DATE_FORMAT(created_at, '%Y-%m-%d') AS date,
           COUNT(*) AS scan_count,
           COALESCE(SUM(CASE WHEN risk_score >= 60 THEN 1 ELSE 0 END), 0) AS high_risk_count
         FROM scans
         WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
         GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
         ORDER BY date ASC`,
        [days]
      ),
      dbQuery(
        `SELECT
           COUNT(*) AS total_scans,
           COALESCE(SUM(CASE WHEN risk_score >= 60 THEN 1 ELSE 0 END), 0) AS high_risk_count
         FROM scans
         WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)`,
        [days]
      ),
      dbQuery(
        `SELECT
           scan_type,
           ROUND(AVG(risk_score), 1) AS avg_risk_score,
           COUNT(*) AS total_scans
         FROM scans
         WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
         GROUP BY scan_type
         ORDER BY scan_type ASC`,
        [days]
      ),
    ]);

    const periodTotalScans = Number(periodRows[0]?.total_scans ?? 0);
    const periodHighRiskCount = Number(periodRows[0]?.high_risk_count ?? 0);

    // Ensure all 4 valid scan types are represented even with 0 scans
    const avgMap = new Map(
      avgRows.map((r) => [
        r.scan_type,
        {
          scanType: r.scan_type,
          avgRiskScore: Number(r.avg_risk_score ?? 0),
          totalScans: Number(r.total_scans ?? 0),
        },
      ])
    );

    const avgRiskByType = VALID_SCAN_TYPES.map(
      (type) => avgMap.get(type) ?? { scanType: type, avgRiskScore: 0, totalScans: 0 }
    );

    return res.json({
      success: true,
      data: {
        days,
        totalScans: periodTotalScans,
        highRiskCount: periodHighRiskCount,
        dailyTrends: dailyRows.map((r) => ({
          date: r.date,
          scanCount: Number(r.scan_count ?? 0),
          highRiskCount: Number(r.high_risk_count ?? 0),
        })),
        avgRiskByType,
      },
    });
  } catch (err) {
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Please try again shortly.',
      });
    }
    return next(err);
  }
});

// ── 5. GET /api/admin/locations (Phase 5.5) ───────────────────────────────────

const adminLocationsValidators = [
  checkQuery('source')
    .optional()
    .isIn(['GPS', 'GEO_IP'])
    .withMessage('source must be either GPS or GEO_IP'),

  checkQuery('riskCategory')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 50 })
    .withMessage('riskCategory must be at most 50 characters'),

  checkQuery('scanType')
    .optional()
    .isIn(VALID_SCAN_TYPES)
    .withMessage(`scanType must be one of: ${VALID_SCAN_TYPES.join(', ')}`),

  checkQuery('city')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('city must be at most 100 characters'),

  checkQuery('state')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('state must be at most 100 characters'),

  checkQuery('startDate')
    .optional()
    .isISO8601()
    .withMessage('startDate must be a valid ISO-8601 date'),

  checkQuery('endDate')
    .optional()
    .isISO8601()
    .withMessage('endDate must be a valid ISO-8601 date'),

  checkQuery('period')
    .optional()
    .isIn(['24h', '7d', '30d'])
    .withMessage('period must be one of: 24h, 7d, 30d'),

  checkQuery('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),

  checkQuery('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),
];

router.get('/locations', adminLocationsValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const page = Math.max(1, parseInt(req.query.page ?? '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '50', 10)));
  const offset = (page - 1) * limit;

  const source = req.query.source ? req.query.source.trim() : null;
  const riskCategory = req.query.riskCategory ? req.query.riskCategory.trim() : null;
  const scanType = req.query.scanType ? req.query.scanType.trim() : null;
  const city = req.query.city ? req.query.city.trim() : null;
  const state = req.query.state ? req.query.state.trim() : null;
  const startDate = req.query.startDate ? String(req.query.startDate).slice(0, 10) : null;
  const endDate = req.query.endDate ? String(req.query.endDate).slice(0, 10) : null;
  const period = req.query.period ? req.query.period.trim() : null;

  try {
    const conditions = [];
    const params = [];

    if (source) {
      conditions.push('loc.location_source = ?');
      params.push(source);
    }

    if (scanType) {
      conditions.push('s.scan_type = ?');
      params.push(scanType);
    }

    if (city) {
      conditions.push('LOWER(COALESCE(loc.city, \'\')) LIKE ?');
      params.push(`%${city.toLowerCase()}%`);
    }

    if (state) {
      conditions.push('LOWER(COALESCE(loc.state, loc.region, \'\')) LIKE ?');
      params.push(`%${state.toLowerCase()}%`);
    }

    if (startDate) {
      conditions.push('loc.captured_at >= ?');
      params.push(`${startDate} 00:00:00`);
    }

    if (endDate) {
      conditions.push('loc.captured_at <= ?');
      params.push(`${endDate} 23:59:59`);
    }

    if (riskCategory) {
      conditions.push(`(
        CASE
          WHEN s.risk_score IS NOT NULL AND s.risk_score >= 60 THEN 'High Risk Indicators'
          WHEN s.risk_score IS NOT NULL AND s.risk_score >= 30 THEN 'Suspicious'
          WHEN s.risk_score IS NOT NULL THEN 'Low Risk Indicators'
          ELSE s.risk_category
        END = ?
      )`);
      params.push(riskCategory);
    }

    if (period === '24h') {
      conditions.push('s.created_at >= NOW() - INTERVAL 24 HOUR');
    } else if (period === '7d') {
      conditions.push('s.created_at >= NOW() - INTERVAL 7 DAY');
    } else if (period === '30d') {
      conditions.push('s.created_at >= NOW() - INTERVAL 30 DAY');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const listParams = [...params, limit, offset];

    // Execute filtered count, global stats, and paginated rows in parallel
    const [
      [countRows],
      [statRows],
      [rows],
    ] = await Promise.all([
      dbQuery(
        `SELECT COUNT(*) AS total
         FROM scan_locations loc
         INNER JOIN scans s ON loc.scan_id = s.id
         ${whereClause}`,
        params
      ),
      dbQuery(`
        SELECT
          COUNT(*) AS total_locations,
          COALESCE(SUM(CASE WHEN loc.location_source = 'GPS' THEN 1 ELSE 0 END), 0) AS gps_count,
          COALESCE(SUM(CASE WHEN loc.location_source = 'GEO_IP' THEN 1 ELSE 0 END), 0) AS geo_ip_count,
          COALESCE(SUM(CASE WHEN s.risk_score >= 60 THEN 1 ELSE 0 END), 0) AS high_risk_count
        FROM scan_locations loc
        INNER JOIN scans s ON loc.scan_id = s.id
      `),
      dbQuery(
        `SELECT
           loc.id,
           loc.scan_id,
           COALESCE(loc.user_id, s.user_id) AS owner_user_id,
           loc.location_source,
           loc.latitude,
           loc.longitude,
           loc.accuracy_meters,
           loc.city,
           COALESCE(loc.state, loc.region) AS state_name,
           loc.region,
           loc.country,
           loc.country_code,
           loc.captured_at,
           s.scan_type,
           s.risk_score,
           s.risk_category,
           s.input_summary,
           s.created_at AS scan_created_at,
           u.name AS user_name,
           u.email AS user_email
         FROM scan_locations loc
         INNER JOIN scans s ON loc.scan_id = s.id
         LEFT JOIN users u ON COALESCE(loc.user_id, s.user_id) = u.id
         ${whereClause}
         ORDER BY loc.captured_at DESC, loc.id DESC
         LIMIT ? OFFSET ?`,
        listParams
      ),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    const stats = {
      total: Number(statRows[0]?.total_locations ?? 0),
      gpsCount: Number(statRows[0]?.gps_count ?? 0),
      geoIpCount: Number(statRows[0]?.geo_ip_count ?? 0),
      highRiskCount: Number(statRows[0]?.high_risk_count ?? 0),
    };

    return res.json({
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        scanId: r.scan_id,
        userId: r.owner_user_id ?? null,
        source: r.location_source,
        locationType: 'SCAN_LOCATION',
        latitude: r.latitude != null ? Number(r.latitude) : null,
        longitude: r.longitude != null ? Number(r.longitude) : null,
        accuracyMeters: r.accuracy_meters != null ? Number(r.accuracy_meters) : null,
        city: r.city ?? null,
        state: r.state_name ?? null,
        region: r.region ?? r.state_name ?? null,
        country: r.country ?? null,
        countryCode: r.country_code ?? null,
        capturedAt: r.captured_at,
        scanType: r.scan_type,
        riskScore: r.risk_score,
        riskCategory: scoreToCategory(r.risk_score, r.risk_category),
        inputSummary: r.input_summary,
        scanCreatedAt: r.scan_created_at,
        userName: r.user_name ?? null,
        userEmail: r.user_email ?? null,
      })),
      stats,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Please try again shortly.',
      });
    }
    return next(err);
  }
});

// ── 6. GET /api/admin/incidents (Reported Fraud Locations & Reports) ──────────

const adminIncidentsValidators = [
  checkQuery('city')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 }),
  checkQuery('state')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 100 }),
  checkQuery('fraudCategory')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 80 }),
  checkQuery('scanType')
    .optional()
    .isIn(VALID_SCAN_TYPES),
  checkQuery('riskCategory')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 50 }),
  checkQuery('startDate')
    .optional()
    .isISO8601(),
  checkQuery('endDate')
    .optional()
    .isISO8601(),
  checkQuery('hasCoordinates')
    .optional()
    .isIn(['true', 'false']),
  checkQuery('page')
    .optional()
    .isInt({ min: 1 }),
  checkQuery('limit')
    .optional()
    .isInt({ min: 1, max: 100 }),
];

router.get('/incidents', adminIncidentsValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const page = Math.max(1, parseInt(req.query.page ?? '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '50', 10)));
  const offset = (page - 1) * limit;

  const city = req.query.city ? req.query.city.trim() : null;
  const state = req.query.state ? req.query.state.trim() : null;
  const fraudCategory = req.query.fraudCategory ? req.query.fraudCategory.trim() : null;
  const scanType = req.query.scanType ? req.query.scanType.trim() : null;
  const riskCategory = req.query.riskCategory ? req.query.riskCategory.trim() : null;
  const startDate = req.query.startDate ? String(req.query.startDate).slice(0, 10) : null;
  const endDate = req.query.endDate ? String(req.query.endDate).slice(0, 10) : null;
  const hasCoordinates = req.query.hasCoordinates ?? null;

  try {
    const conditions = [];
    const params = [];

    if (city) {
      conditions.push("LOWER(COALESCE(fi.incident_city, '')) LIKE ?");
      params.push(`%${city.toLowerCase()}%`);
    }
    if (state) {
      conditions.push("LOWER(COALESCE(fi.incident_state, '')) LIKE ?");
      params.push(`%${state.toLowerCase()}%`);
    }
    if (fraudCategory) {
      conditions.push('fi.fraud_category = ?');
      params.push(fraudCategory);
    }
    if (scanType) {
      conditions.push('s.scan_type = ?');
      params.push(scanType);
    }
    if (riskCategory) {
      conditions.push(`(
        CASE
          WHEN s.risk_score IS NOT NULL AND s.risk_score >= 60 THEN 'High Risk Indicators'
          WHEN s.risk_score IS NOT NULL AND s.risk_score >= 30 THEN 'Suspicious'
          WHEN s.risk_score IS NOT NULL THEN 'Low Risk Indicators'
          ELSE s.risk_category
        END = ?
      )`);
      params.push(riskCategory);
    }
    if (startDate) {
      conditions.push('fi.incident_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('fi.incident_date <= ?');
      params.push(endDate);
    }
    if (hasCoordinates === 'true') {
      conditions.push('fi.approx_latitude IS NOT NULL AND fi.approx_longitude IS NOT NULL');
    } else if (hasCoordinates === 'false') {
      conditions.push('(fi.approx_latitude IS NULL OR fi.approx_longitude IS NULL)');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const listParams = [...params, limit, offset];

    const [
      [countRows],
      [statRows],
      [rows],
    ] = await Promise.all([
      dbQuery(
        `SELECT COUNT(*) AS total
         FROM fraud_incidents fi
         LEFT JOIN scans s ON fi.scan_id = s.id
         ${whereClause}`,
        params
      ),
      dbQuery(`
        SELECT
          COUNT(*) AS total_incidents,
          COALESCE(SUM(CASE WHEN fi.approx_latitude IS NOT NULL AND fi.approx_longitude IS NOT NULL THEN 1 ELSE 0 END), 0) AS mapped_count,
          COALESCE(SUM(CASE WHEN fi.verification_status = 'USER_REPORTED_UNVERIFIED' THEN 1 ELSE 0 END), 0) AS unverified_count,
          COALESCE(SUM(CASE WHEN fi.scan_id IS NOT NULL THEN 1 ELSE 0 END), 0) AS linked_scan_count,
          COALESCE(SUM(CASE WHEN s.risk_score >= 60 THEN 1 ELSE 0 END), 0) AS high_risk_linked_count
        FROM fraud_incidents fi
        LEFT JOIN scans s ON fi.scan_id = s.id
      `),
      dbQuery(
        `SELECT
           fi.id,
           fi.user_id,
           fi.scan_id,
           fi.incident_city,
           fi.incident_state,
           fi.incident_country,
           fi.approx_latitude,
           fi.approx_longitude,
           fi.incident_date,
           fi.fraud_category,
           fi.transaction_ref,
           fi.description,
           fi.verification_status,
           fi.created_at,
           u.name AS user_name,
           u.email AS user_email,
           s.scan_type,
           s.risk_score,
           s.risk_category,
           s.input_summary,
           sl.latitude AS scan_lat,
           sl.longitude AS scan_lng,
           sl.city AS scan_city,
           COALESCE(sl.state, sl.region) AS scan_state,
           sl.country AS scan_country,
           sl.location_source AS scan_loc_source
         FROM fraud_incidents fi
         INNER JOIN users u ON fi.user_id = u.id
         LEFT JOIN scans s ON fi.scan_id = s.id
         LEFT JOIN scan_locations sl ON s.id = sl.scan_id
         ${whereClause}
         ORDER BY fi.created_at DESC, fi.id DESC
         LIMIT ? OFFSET ?`,
        listParams
      ),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    const stats = {
      total: Number(statRows[0]?.total_incidents ?? 0),
      mappedCount: Number(statRows[0]?.mapped_count ?? 0),
      unverifiedCount: Number(statRows[0]?.unverified_count ?? 0),
      linkedScanCount: Number(statRows[0]?.linked_scan_count ?? 0),
      highRiskLinkedCount: Number(statRows[0]?.high_risk_linked_count ?? 0),
    };

    return res.json({
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        userName: r.user_name ?? null,
        userEmail: r.user_email ?? null,
        scanId: r.scan_id ?? null,
        locationType: 'REPORTED_FRAUD_LOCATION',
        verificationStatus: r.verification_status,
        verificationLabel:
          r.verification_status === 'REVIEWED'
            ? 'Reviewed by team (user-reported)'
            : 'Reported by user — not independently verified',
        incidentCity: r.incident_city ?? null,
        incidentState: r.incident_state ?? null,
        incidentCountry: r.incident_country ?? null,
        approxLatitude: r.approx_latitude != null ? Number(r.approx_latitude) : null,
        approxLongitude: r.approx_longitude != null ? Number(r.approx_longitude) : null,
        incidentDate: r.incident_date,
        fraudCategory: r.fraud_category,
        transactionRef: r.transaction_ref ?? null,
        description: r.description,
        createdAt: r.created_at,
        linkedScan: r.scan_id
          ? {
              id: r.scan_id,
              scanType: r.scan_type,
              riskScore: r.risk_score,
              riskCategory: scoreToCategory(r.risk_score, r.risk_category),
              inputSummary: r.input_summary,
            }
          : null,
        linkedScanLocation:
          r.scan_id && r.scan_lat != null && r.scan_lng != null
            ? {
                source: r.scan_loc_source,
                latitude: Number(r.scan_lat),
                longitude: Number(r.scan_lng),
                city: r.scan_city ?? null,
                state: r.scan_state ?? null,
                country: r.scan_country ?? null,
              }
            : null,
      })),
      stats,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Please try again shortly.',
      });
    }
    return next(err);
  }
});

module.exports = router;

