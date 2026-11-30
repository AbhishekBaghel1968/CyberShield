
/**
 * CyberShield Phase 4 — Scan Routes (Authenticated)
 *
 * POST /api/scans  — Validate and persist a scan result for the logged-in user.
 * GET  /api/scans  — Retrieve paginated scan records belonging to the logged-in user.
 *
 * Authentication: both endpoints require a valid HttpOnly JWT cookie (requireAuth).
 * The user_id is ALWAYS taken from req.user.id (set by requireAuth middleware).
 * It is NEVER trusted from the request body or query string.
 *
 * Privacy:
 * - Full submitted content is NEVER stored.
 * - Only a safe input summary is saved.
 * - OTPs, PINs, passwords and banking messages must never be submitted.
 */

'use strict';

const { Router } = require('express');
const { body, query, validationResult } = require('express-validator');
const { query: dbQuery } = require('../db/connection');
const requireAuth = require('../middleware/requireAuth');
const { scanLimiter } = require('../middleware/rateLimiter');
const { resolveGeoIp, getClientIp } = require('../services/geoIpService');

const router = Router();

const VALID_SCAN_TYPES = ['url', 'sms', 'email', 'upi'];

// DB unavailability helper — consistent with auth.js
function isDbUnavailable(err) {
  return (
    err.code === 'ECONNREFUSED' ||
    err.code === 'ER_ACCESS_DENIED_ERROR' ||
    err.errno === -4078
  );
}

// ── Safe input summary ─────────────────────────────────────────────

function deriveInputSummary(scanType, payload) {
  try {
    if (scanType === 'url') {
      const parsed = new URL(payload.inputSummary ?? '');
      return `url:${parsed.hostname.slice(0, 100)}`;
    }

    if (scanType === 'email') {
      const sender = (payload.inputSummary ?? '').trim();
      const at = sender.lastIndexOf('@');
      const domain = at >= 0 ? sender.slice(at + 1) : '';
      return `email-domain:${domain.slice(0, 100)}`;
    }

    if (scanType === 'sms') {
      return 'sms-message';
    }

    if (scanType === 'upi') {
      const input = (payload.inputSummary ?? '').trim();

      if (input.includes('@') && !input.includes(' ')) {
        const handle = input.split('@')[1] ?? '';
        return `upi-handle:${handle.slice(0, 50)}`;
      }

      return 'upi-message';
    }
  } catch {
    // Use generic summary if parsing fails.
  }

  return `${scanType}-scan`;
}

// ── POST validation ────────────────────────────────────────────────

const createScanValidators = [
  body('scanType')
    .isIn(VALID_SCAN_TYPES)
    .withMessage(`scanType must be one of: ${VALID_SCAN_TYPES.join(', ')}`),

  body('riskScore')
    .isInt({ min: 0, max: 100 })
    .withMessage('riskScore must be an integer between 0 and 100'),

  body('riskCategory')
    .isString()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('riskCategory must be a non-empty string (max 50 chars)'),

  body('indicators')
    .isArray({ max: 50 })
    .withMessage('indicators must be an array with at most 50 items'),

  body('indicators.*.id')
    .optional()
    .isString()
    .isLength({ max: 80 }),

  body('indicators.*.label')
    .optional()
    .isString()
    .isLength({ max: 200 }),

  body('indicators.*.weight')
    .optional()
    .isInt({ min: 0, max: 100 }),

  body('inputSummary')
    .optional()
    .isString()
    .isLength({ max: 512 }),

  body('requireGps')
    .optional()
    .isBoolean()
    .withMessage('requireGps must be a boolean'),

  body('location')
    .optional()
    .isObject()
    .withMessage('location must be an object'),

  body('location.requireGps')
    .optional()
    .isBoolean()
    .withMessage('location.requireGps must be a boolean'),

  body('location.gpsDenied')
    .optional()
    .isBoolean()
    .withMessage('location.gpsDenied must be a boolean'),

  body('location.freshCapture')
    .optional()
    .isBoolean()
    .withMessage('location.freshCapture must be a boolean'),

  body('location.source')
    .optional()
    .isIn(['GPS', 'GEO_IP'])
    .withMessage('location.source must be either GPS or GEO_IP'),

  body('location.latitude')
    .optional({ values: 'null' })
    .isFloat({ min: -90, max: 90 })
    .withMessage('location.latitude must be a float between -90 and 90'),

  body('location.longitude')
    .optional({ values: 'null' })
    .isFloat({ min: -180, max: 180 })
    .withMessage('location.longitude must be a float between -180 and 180'),

  body('location.accuracy')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('location.accuracy must be a non-negative float'),

  body('location.city')
    .optional({ values: 'null' })
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('location.city must be at most 100 characters'),

  body('location.state')
    .optional({ values: 'null' })
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('location.state must be at most 100 characters'),

  body('location.country')
    .optional({ values: 'null' })
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('location.country must be at most 100 characters'),

  body('location.capturedAt')
    .optional({ values: 'null' })
    .isISO8601()
    .withMessage('location.capturedAt must be a valid ISO-8601 timestamp'),

  body('location.allowGeoIpFallback')
    .optional()
    .isBoolean()
    .withMessage('location.allowGeoIpFallback must be a boolean'),

  body('location.consentGiven')
    .optional()
    .isBoolean()
    .withMessage('location.consentGiven must be a boolean'),

  body('location.consent')
    .optional()
    .custom((val) => typeof val === 'boolean' || val === 'granted' || val === 'denied')
    .withMessage('location.consent must be a boolean or "granted"/"denied"'),

  body('location.status')
    .optional()
    .isIn(['granted', 'denied'])
    .withMessage('location.status must be "granted" or "denied"'),
];

function evaluateConsentState(locationInput) {
  if (!locationInput || typeof locationInput !== 'object') {
    return {
      isConsentValid: false,
      hasExplicitDenial: false,
      hasExplicitAffirmation: false,
      hasConflict: false,
      hasValidGpsCoords: false,
    };
  }

  const consentVal =
    typeof locationInput.consent === 'string'
      ? locationInput.consent.toLowerCase().trim()
      : locationInput.consent;
  const statusVal =
    typeof locationInput.status === 'string'
      ? locationInput.status.toLowerCase().trim()
      : locationInput.status;

  const hasExplicitDenial =
    locationInput.gpsDenied === true ||
    locationInput.consentGiven === false ||
    consentVal === false ||
    consentVal === 'denied' ||
    statusVal === 'denied';

  const hasExplicitAffirmation =
    locationInput.consentGiven === true ||
    consentVal === true ||
    consentVal === 'granted' ||
    statusVal === 'granted';

  const hasConflict =
    (hasExplicitAffirmation && hasExplicitDenial) ||
    (locationInput.consentGiven === true && (consentVal === false || consentVal === 'denied')) ||
    (locationInput.consentGiven === false && (consentVal === true || consentVal === 'granted'));

  const isConsentValid = hasExplicitAffirmation && !hasExplicitDenial && !hasConflict;

  const hasValidGpsCoords =
    locationInput.source === 'GPS' &&
    typeof locationInput.latitude === 'number' &&
    typeof locationInput.longitude === 'number' &&
    Number.isFinite(locationInput.latitude) &&
    Number.isFinite(locationInput.longitude) &&
    locationInput.latitude >= -90 &&
    locationInput.latitude <= 90 &&
    locationInput.longitude >= -180 &&
    locationInput.longitude <= 180;

  return {
    isConsentValid,
    hasExplicitDenial,
    hasExplicitAffirmation,
    hasConflict,
    hasValidGpsCoords,
  };
}

// ── POST /api/scans ────────────────────────────────────────────────

router.post('/', scanLimiter, requireAuth, createScanValidators, async (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      errors: errors.array(),
    });
  }

  const { scanType, riskScore, riskCategory, indicators } = req.body;
  const locationInput = req.body.location;
  const requireGps = req.body.requireGps === true || locationInput?.requireGps === true;
  const consentCheck = evaluateConsentState(locationInput);

  // Enforce mandatory fresh GPS before persisting any scan when GPS enforcement is active
  if (requireGps) {
    if (
      !locationInput ||
      typeof locationInput !== 'object' ||
      !consentCheck.isConsentValid ||
      !consentCheck.hasValidGpsCoords ||
      locationInput.gpsDenied === true
    ) {
      return res.status(400).json({
        success: false,
        error: 'Fresh GPS location permission and valid coordinates are required before executing a scan.',
      });
    }
  }

  const safeSummary = deriveInputSummary(scanType, req.body);

  const sanitisedIndicators = (indicators ?? []).map(
    ({ id, label, weight }) => ({
      id: id ?? null,
      label: label ?? null,
      weight: weight ?? 0,
    })
  );

  try {
    const [result] = await dbQuery(
      `INSERT INTO scans
       (user_id, scan_type, input_summary, risk_score, risk_category, indicators_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        req.user.id, // Always from verified JWT — never from request body
        scanType,
        safeSummary,
        riskScore,
        riskCategory,
        JSON.stringify(sanitisedIndicators),
      ]
    );

    const scanId = result.insertId;
    let savedLocation = null;

    // Phase 5.5 / 5.8.1 / 5.8.2 / Master Upgrade: Consent-verified scan location persistence
    // 1. Denied consent or gpsDenied always takes precedence over any other flag.
    // 2. Missing consent never triggers GPS or Geo-IP collection.
    // 3. Client-supplied allowGeoIpFallback alone is insufficient, and Geo-IP never bypasses denied GPS.
    // 4. Conflicting consentGiven and consent values fail closed.
    if (locationInput && typeof locationInput === 'object') {
      try {
        if (!consentCheck.isConsentValid) {
          // Zero location telemetry collected: missing, denied, or conflicting consent fails closed
        } else if (consentCheck.hasValidGpsCoords) {
          const accuracy =
            typeof locationInput.accuracy === 'number' && locationInput.accuracy >= 0
              ? locationInput.accuracy
              : null;
          let capturedAt = new Date();
          if (locationInput.capturedAt) {
            const parsedDate = new Date(locationInput.capturedAt);
            if (!Number.isNaN(parsedDate.getTime())) {
              capturedAt = parsedDate;
            }
          }
          const city = locationInput.city ? String(locationInput.city).trim().slice(0, 100) : null;
          const state = locationInput.state ? String(locationInput.state).trim().slice(0, 100) : null;
          const country = locationInput.country ? String(locationInput.country).trim().slice(0, 100) : null;

          await dbQuery(
            `INSERT INTO scan_locations
             (scan_id, user_id, latitude, longitude, accuracy_meters, location_source, city, state, region, country, captured_at)
             VALUES (?, ?, ?, ?, ?, 'GPS', ?, ?, ?, ?, ?)`,
            [scanId, req.user.id, locationInput.latitude, locationInput.longitude, accuracy, city, state, state, country, capturedAt]
          );

          savedLocation = {
            source: 'GPS',
            userId: req.user.id,
            latitude: locationInput.latitude,
            longitude: locationInput.longitude,
            accuracyMeters: accuracy,
            city,
            state,
            country,
            capturedAt: capturedAt.toISOString(),
          };
        } else if (!requireGps && !consentCheck.hasExplicitDenial && locationInput.allowGeoIpFallback === true) {
          // Geo-IP fallback is ONLY permitted when explicit consent is verified AND GPS was not denied.
          const clientIp = getClientIp(req);
          const geoResult = await resolveGeoIp(clientIp);

          if (geoResult && geoResult.latitude != null && geoResult.longitude != null) {
            await dbQuery(
              `INSERT INTO scan_locations
               (scan_id, user_id, latitude, longitude, accuracy_meters, location_source, city, state, region, country, country_code, captured_at)
               VALUES (?, ?, ?, ?, NULL, 'GEO_IP', ?, ?, ?, ?, ?, NOW())`,
              [
                scanId,
                req.user.id,
                geoResult.latitude,
                geoResult.longitude,
                geoResult.city,
                geoResult.region,
                geoResult.region,
                geoResult.country,
                geoResult.country_code,
              ]
            );

            savedLocation = {
              source: 'GEO_IP',
              userId: req.user.id,
              latitude: geoResult.latitude,
              longitude: geoResult.longitude,
              city: geoResult.city,
              state: geoResult.region,
              country: geoResult.country,
            };
          }
        }
      } catch (locErr) {
        // Location failure must NEVER fail the scan itself
        console.warn('[Location] Non-fatal location persistence error:', locErr.message);
      }
    }

    return res.status(201).json({
      success: true,
      data: {
        id: scanId,
        scanType,
        riskScore,
        riskCategory,
        indicatorCount: sanitisedIndicators.length,
        createdAt: new Date().toISOString(),
        location: savedLocation,
      },
    });
  } catch (err) {
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Scan was not persisted.',
      });
    }

    return next(err);
  }
});

// ── GET validation ─────────────────────────────────────────────────

const listScansValidators = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),

  query('scanType')
    .optional()
    .isIn(VALID_SCAN_TYPES)
    .withMessage(`scanType filter must be one of: ${VALID_SCAN_TYPES.join(', ')}`),
];

// ── Safe JSON parser ───────────────────────────────────────────────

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

  if (value && typeof value === 'object') {
    return [];
  }

  return [];
}

// ── GET /api/scans ─────────────────────────────────────────────────
// Returns only the authenticated user's own scan records.

router.get('/', requireAuth, listScansValidators, async (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      errors: errors.array(),
    });
  }

  const page = Math.max(1, parseInt(req.query.page ?? '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '20', 10)));
  const offset = (page - 1) * limit;
  const scanTypeFilter = req.query.scanType ?? null;

  // Always scope to the authenticated user — never expose other users' records
  const userId = req.user.id;

  try {
    const conditions = scanTypeFilter
      ? 'WHERE s.user_id = ? AND s.scan_type = ?'
      : 'WHERE s.user_id = ?';

    const params = scanTypeFilter
      ? [userId, scanTypeFilter, limit, offset]
      : [userId, limit, offset];
    const countParams = scanTypeFilter ? [userId, scanTypeFilter] : [userId];

    // Execute paginated scan list (with own scan location) and total count + summary in parallel
    const [[rows], [countRows], [typeRows], [riskRows]] = await Promise.all([
      dbQuery(
        `SELECT
           s.id,
           s.scan_type,
           s.input_summary,
           s.risk_score,
           s.risk_category,
           s.indicators_json,
           s.created_at,
           loc.id AS loc_id,
           loc.location_source AS loc_source,
           loc.latitude AS loc_latitude,
           loc.longitude AS loc_longitude,
           loc.accuracy_meters AS loc_accuracy_meters,
           loc.city AS loc_city,
           COALESCE(loc.state, loc.region) AS loc_state,
           loc.country AS loc_country,
           loc.country_code AS loc_country_code,
           loc.captured_at AS loc_captured_at
         FROM scans s
         LEFT JOIN scan_locations loc ON s.id = loc.scan_id
         ${conditions}
         ORDER BY s.created_at DESC, s.id DESC
         LIMIT ? OFFSET ?`,
        params
      ),
      dbQuery(
        `SELECT COUNT(*) AS total FROM scans s ${conditions}`,
        countParams
      ),
      dbQuery(
        `SELECT scan_type, COUNT(*) AS cnt FROM scans WHERE user_id = ? GROUP BY scan_type`,
        [userId]
      ),
      dbQuery(
        `SELECT COALESCE(SUM(CASE WHEN risk_score >= 60 THEN 1 ELSE 0 END), 0) AS high_risk_count FROM scans WHERE user_id = ?`,
        [userId]
      ),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    const byType = { url: 0, sms: 0, email: 0, upi: 0 };
    for (const r of typeRows) {
      if (Object.prototype.hasOwnProperty.call(byType, r.scan_type)) {
        byType[r.scan_type] = Number(r.cnt ?? 0);
      }
    }

    return res.json({
      success: true,

      data: rows.map((row) => ({
        id: row.id,
        scanType: row.scan_type,
        inputSummary: row.input_summary,
        riskScore: row.risk_score,
        riskCategory: row.risk_category,

        indicators: parseIndicators(row.indicators_json),

        createdAt: row.created_at,
        location: row.loc_id
          ? {
              id: row.loc_id,
              source: row.loc_source,
              latitude: row.loc_latitude != null ? Number(row.loc_latitude) : null,
              longitude: row.loc_longitude != null ? Number(row.loc_longitude) : null,
              accuracyMeters:
                row.loc_accuracy_meters != null ? Number(row.loc_accuracy_meters) : null,
              city: row.loc_city ?? null,
              state: row.loc_state ?? null,
              country: row.loc_country ?? null,
              countryCode: row.loc_country_code ?? null,
              capturedAt: row.loc_captured_at,
            }
          : null,
      })),

      summary: {
        byType,
        highRiskCount: Number(riskRows[0]?.high_risk_count ?? 0),
      },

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
        error: 'Database is unavailable. Configure MySQL and restart the server.',
      });
    }

    return next(err);
  }
});

module.exports = router;
