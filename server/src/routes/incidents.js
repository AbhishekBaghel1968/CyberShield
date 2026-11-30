/**
 * CyberShield — Fraud Incident Reporting Routes (Authenticated)
 *
 * Strictly manages user-reported fraud incidents & Reported Fraud Locations
 * (`fraud_incidents` table), completely separate from device GPS Scan Location
 * (`scan_locations` table).
 *
 * Security & Privacy:
 *  - All endpoints require authentication (requireAuth).
 *  - user_id is ALWAYS derived from req.user.id — never from request body.
 *  - Verification status ALWAYS starts at 'USER_REPORTED_UNVERIFIED'.
 *  - Optional scanId is verified to belong to req.user.id (IDOR prevention).
 *  - Never accept or persist OTPs, PINs, or account passwords.
 */

'use strict';

const { Router } = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { query: dbQuery } = require('../db/connection');
const requireAuth = require('../middleware/requireAuth');

const router = Router();

router.use(requireAuth);

const VALID_FRAUD_CATEGORIES = [
  'Phishing URL',
  'SMS / Smishing',
  'Email Scam',
  'UPI / Payment Fraud',
  'Fake Customer Care / Support',
  'Impersonation / KYC Scam',
  'Job / Lottery Scam',
  'Other Digital Fraud',
];

function isDbUnavailable(err) {
  return (
    err.code === 'ECONNREFUSED' ||
    err.code === 'ER_ACCESS_DENIED_ERROR' ||
    err.errno === -4078
  );
}

const createIncidentValidators = [
  body('scanId')
    .optional({ values: 'null' })
    .isInt({ min: 1 })
    .withMessage('scanId must be a positive integer'),

  body('incidentCity')
    .optional({ values: 'null' })
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('incidentCity must be at most 100 characters'),

  body('incidentState')
    .optional({ values: 'null' })
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('incidentState must be at most 100 characters'),

  body('incidentCountry')
    .optional({ values: 'null' })
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage('incidentCountry must be at most 100 characters'),

  body('approxLatitude')
    .optional({ values: 'null' })
    .isFloat({ min: -90, max: 90 })
    .withMessage('approxLatitude must be between -90 and 90'),

  body('approxLongitude')
    .optional({ values: 'null' })
    .isFloat({ min: -180, max: 180 })
    .withMessage('approxLongitude must be between -180 and 180'),

  body('incidentDate')
    .isISO8601()
    .withMessage('incidentDate must be a valid YYYY-MM-DD date'),

  body('fraudCategory')
    .isString()
    .trim()
    .isIn(VALID_FRAUD_CATEGORIES)
    .withMessage(`fraudCategory must be one of: ${VALID_FRAUD_CATEGORIES.join(', ')}`),

  body('transactionRef')
    .optional({ values: 'null' })
    .isString()
    .trim()
    .isLength({ max: 120 })
    .withMessage('transactionRef must be at most 120 characters'),

  body('description')
    .isString()
    .trim()
    .isLength({ min: 10, max: 1500 })
    .withMessage('description must be between 10 and 1500 characters'),
];

const listIncidentsValidators = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),
];

// ── POST /api/incidents ─────────────────────────────────────────────────────

router.post('/', createIncidentValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      errors: errors.array(),
    });
  }

  const userId = req.user.id;
  const scanId = req.body.scanId != null ? parseInt(req.body.scanId, 10) : null;
  const incidentCity = req.body.incidentCity?.trim() || null;
  const incidentState = req.body.incidentState?.trim() || null;
  const incidentCountry = req.body.incidentCountry?.trim() || 'India';
  const approxLatitude =
    req.body.approxLatitude !== undefined && req.body.approxLatitude !== null && req.body.approxLatitude !== ''
      ? Number(req.body.approxLatitude)
      : null;
  const approxLongitude =
    req.body.approxLongitude !== undefined && req.body.approxLongitude !== null && req.body.approxLongitude !== ''
      ? Number(req.body.approxLongitude)
      : null;
  const incidentDate = String(req.body.incidentDate).slice(0, 10);
  const fraudCategory = req.body.fraudCategory.trim();
  const transactionRef = req.body.transactionRef?.trim() || null;
  const description = req.body.description.trim();

  if (
    (approxLatitude != null && approxLongitude == null) ||
    (approxLatitude == null && approxLongitude != null)
  ) {
    return res.status(422).json({
      success: false,
      error: 'Both approxLatitude and approxLongitude must be provided together if supplying approximate coordinates.',
    });
  }

  try {
    // IDOR check: if scanId is supplied, confirm it belongs to the authenticated user
    if (scanId !== null) {
      const [scanRows] = await dbQuery(
        'SELECT id FROM scans WHERE id = ? AND user_id = ?',
        [scanId, userId]
      );
      if (scanRows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Linked scan record was not found for your account.',
        });
      }
    }

    const [result] = await dbQuery(
      `INSERT INTO fraud_incidents
       (user_id, scan_id, incident_city, incident_state, incident_country,
        approx_latitude, approx_longitude, incident_date, fraud_category,
        transaction_ref, description, verification_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USER_REPORTED_UNVERIFIED')`,
      [
        userId,
        scanId,
        incidentCity,
        incidentState,
        incidentCountry,
        approxLatitude,
        approxLongitude,
        incidentDate,
        fraudCategory,
        transactionRef,
        description,
      ]
    );

    return res.status(201).json({
      success: true,
      data: {
        id: result.insertId,
        userId,
        scanId,
        incidentCity,
        incidentState,
        incidentCountry,
        approxLatitude,
        approxLongitude,
        incidentDate,
        fraudCategory,
        transactionRef,
        description,
        verificationStatus: 'USER_REPORTED_UNVERIFIED',
        verificationLabel: 'Reported by user — not independently verified',
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Fraud incident report was not saved.',
      });
    }
    return next(err);
  }
});

// ── GET /api/incidents ──────────────────────────────────────────────────────

router.get('/', listIncidentsValidators, async (req, res, next) => {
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
  const userId = req.user.id;

  try {
    const [[rows], [countRows]] = await Promise.all([
      dbQuery(
        `SELECT
           fi.id,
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
           s.scan_type,
           s.risk_score,
           s.risk_category,
           s.input_summary
         FROM fraud_incidents fi
         LEFT JOIN scans s ON fi.scan_id = s.id AND s.user_id = ?
         WHERE fi.user_id = ?
         ORDER BY fi.created_at DESC, fi.id DESC
         LIMIT ? OFFSET ?`,
        [userId, userId, limit, offset]
      ),
      dbQuery('SELECT COUNT(*) AS total FROM fraud_incidents WHERE user_id = ?', [userId]),
    ]);

    const total = Number(countRows[0]?.total ?? 0);

    return res.json({
      success: true,
      data: rows.map((row) => ({
        id: row.id,
        scanId: row.scan_id ?? null,
        incidentCity: row.incident_city ?? null,
        incidentState: row.incident_state ?? null,
        incidentCountry: row.incident_country ?? null,
        approxLatitude: row.approx_latitude != null ? Number(row.approx_latitude) : null,
        approxLongitude: row.approx_longitude != null ? Number(row.approx_longitude) : null,
        incidentDate: row.incident_date,
        fraudCategory: row.fraud_category,
        transactionRef: row.transaction_ref ?? null,
        description: row.description,
        verificationStatus: row.verification_status,
        verificationLabel:
          row.verification_status === 'REVIEWED'
            ? 'Reviewed by team (user-reported)'
            : 'Reported by user — not independently verified',
        createdAt: row.created_at,
        linkedScan: row.scan_id
          ? {
              id: row.scan_id,
              scanType: row.scan_type,
              riskScore: row.risk_score,
              riskCategory: row.risk_category,
              inputSummary: row.input_summary,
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

// ── GET /api/incidents/:id ──────────────────────────────────────────────────

router.get(
  '/:id',
  [param('id').isInt({ min: 1 }).withMessage('Incident id must be a positive integer')],
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ success: false, errors: errors.array() });
    }

    const incidentId = parseInt(req.params.id, 10);
    const userId = req.user.id;

    try {
      const [rows] = await dbQuery(
        `SELECT * FROM fraud_incidents WHERE id = ? AND user_id = ? LIMIT 1`,
        [incidentId, userId]
      );

      if (rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Fraud incident report not found.',
        });
      }

      const row = rows[0];
      return res.json({
        success: true,
        data: {
          id: row.id,
          scanId: row.scan_id ?? null,
          incidentCity: row.incident_city ?? null,
          incidentState: row.incident_state ?? null,
          incidentCountry: row.incident_country ?? null,
          approxLatitude: row.approx_latitude != null ? Number(row.approx_latitude) : null,
          approxLongitude: row.approx_longitude != null ? Number(row.approx_longitude) : null,
          incidentDate: row.incident_date,
          fraudCategory: row.fraud_category,
          transactionRef: row.transaction_ref ?? null,
          description: row.description,
          verificationStatus: row.verification_status,
          verificationLabel:
            row.verification_status === 'REVIEWED'
              ? 'Reviewed by team (user-reported)'
              : 'Reported by user — not independently verified',
          createdAt: row.created_at,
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
  }
);

module.exports = router;
module.exports.VALID_FRAUD_CATEGORIES = VALID_FRAUD_CATEGORIES;
