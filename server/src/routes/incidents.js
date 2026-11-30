/**
 * CyberShield — Fraud Incident Reporting Routes (Authenticated, MongoDB)
 *
 * Manages user-reported fraud incidents & Reported Fraud Locations
 * (`fraud_incidents` collection), strictly separate from Scan Location
 * (`scan_locations` collection).
 */

'use strict';

const { Router } = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { mongoose } = require('../db/connection');
const FraudIncident = require('../models/FraudIncident');
const Scan = require('../models/Scan');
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
  if (!err) return false;
  return (
    err.name === 'MongoNetworkError' ||
    err.name === 'MongoServerSelectionError' ||
    err.name === 'MongooseServerSelectionError' ||
    err.code === 'ECONNREFUSED' ||
    mongoose.connection.readyState !== 1
  );
}

const createIncidentValidators = [
  body('scanId')
    .optional({ values: 'null' })
    .isMongoId()
    .withMessage('scanId must be a valid ID'),
  body('incidentCity').optional({ values: 'null' }).isString().trim().isLength({ max: 100 }),
  body('incidentState').optional({ values: 'null' }).isString().trim().isLength({ max: 100 }),
  body('incidentCountry').optional({ values: 'null' }).isString().trim().isLength({ max: 100 }),
  body('approxLatitude').optional({ values: 'null' }).isFloat({ min: -90, max: 90 }),
  body('approxLongitude').optional({ values: 'null' }).isFloat({ min: -180, max: 180 }),
  body('incidentDate').isISO8601().withMessage('incidentDate must be a valid YYYY-MM-DD date'),
  body('fraudCategory')
    .isString()
    .trim()
    .isIn(VALID_FRAUD_CATEGORIES)
    .withMessage(`fraudCategory must be one of: ${VALID_FRAUD_CATEGORIES.join(', ')}`),
  body('transactionRef').optional({ values: 'null' }).isString().trim().isLength({ max: 120 }),
  body('description')
    .isString()
    .trim()
    .isLength({ min: 10, max: 1500 })
    .withMessage('description must be between 10 and 1500 characters'),
];

const listIncidentsValidators = [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
];

router.post('/', createIncidentValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const userId = req.user.id;
  const scanId = req.body.scanId ? String(req.body.scanId) : null;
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
  const incidentDate = new Date(String(req.body.incidentDate).slice(0, 10));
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
    if (scanId !== null) {
      const scanOwned = await Scan.findOne({ _id: scanId, userId }).select('_id').lean();
      if (!scanOwned) {
        return res.status(404).json({
          success: false,
          error: 'Linked scan record was not found for your account.',
        });
      }
    }

    const doc = await FraudIncident.create({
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
    });

    return res.status(201).json({
      success: true,
      data: {
        id: String(doc._id),
        userId,
        scanId,
        incidentCity,
        incidentState,
        incidentCountry,
        approxLatitude,
        approxLongitude,
        incidentDate: doc.incidentDate.toISOString().slice(0, 10),
        fraudCategory,
        transactionRef,
        description,
        verificationStatus: 'USER_REPORTED_UNVERIFIED',
        verificationLabel: 'Reported by user — not independently verified',
        createdAt: doc.createdAt.toISOString(),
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

router.get('/', listIncidentsValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const page = Math.max(1, parseInt(req.query.page ?? '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '20', 10)));
  const skip = (page - 1) * limit;
  const userId = req.user.id;

  try {
    const [rows, total] = await Promise.all([
      FraudIncident.find({ userId })
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      FraudIncident.countDocuments({ userId }),
    ]);

    const linkedScanIds = rows.map((r) => r.scanId).filter(Boolean);
    const linkedScans = linkedScanIds.length
      ? await Scan.find({ _id: { $in: linkedScanIds }, userId }).lean()
      : [];
    const scanMap = new Map(linkedScans.map((s) => [String(s._id), s]));

    return res.json({
      success: true,
      data: rows.map((row) => {
        const s = row.scanId ? scanMap.get(String(row.scanId)) : null;
        return {
          id: String(row._id),
          scanId: row.scanId ? String(row.scanId) : null,
          incidentCity: row.incidentCity ?? null,
          incidentState: row.incidentState ?? null,
          incidentCountry: row.incidentCountry ?? null,
          approxLatitude: row.approxLatitude != null ? Number(row.approxLatitude) : null,
          approxLongitude: row.approxLongitude != null ? Number(row.approxLongitude) : null,
          incidentDate: row.incidentDate,
          fraudCategory: row.fraudCategory,
          transactionRef: row.transactionRef ?? null,
          description: row.description,
          verificationStatus: row.verificationStatus,
          verificationLabel:
            row.verificationStatus === 'REVIEWED'
              ? 'Reviewed by team (user-reported)'
              : 'Reported by user — not independently verified',
          createdAt: row.createdAt,
          linkedScan: s
            ? {
                id: String(s._id),
                scanType: s.scanType,
                riskScore: s.riskScore,
                riskCategory: s.riskCategory,
                inputSummary: s.inputSummary,
              }
            : null,
        };
      }),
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

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Incident id must be a valid ID')],
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ success: false, errors: errors.array() });
    }

    try {
      const row = await FraudIncident.findOne({
        _id: req.params.id,
        userId: req.user.id,
      }).lean();

      if (!row) {
        return res.status(404).json({
          success: false,
          error: 'Fraud incident report not found.',
        });
      }

      return res.json({
        success: true,
        data: {
          id: String(row._id),
          scanId: row.scanId ? String(row.scanId) : null,
          incidentCity: row.incidentCity ?? null,
          incidentState: row.incidentState ?? null,
          incidentCountry: row.incidentCountry ?? null,
          approxLatitude: row.approxLatitude != null ? Number(row.approxLatitude) : null,
          approxLongitude: row.approxLongitude != null ? Number(row.approxLongitude) : null,
          incidentDate: row.incidentDate,
          fraudCategory: row.fraudCategory,
          transactionRef: row.transactionRef ?? null,
          description: row.description,
          verificationStatus: row.verificationStatus,
          verificationLabel:
            row.verificationStatus === 'REVIEWED'
              ? 'Reviewed by team (user-reported)'
              : 'Reported by user — not independently verified',
          createdAt: row.createdAt,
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
