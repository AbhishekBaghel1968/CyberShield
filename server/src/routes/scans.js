/**
 * CyberShield — Scan Routes (Authenticated, MongoDB)
 *
 * POST /api/scans  — Validate and persist a scan result for the logged-in user.
 * GET  /api/scans  — Retrieve paginated scan records belonging to the logged-in user.
 */

'use strict';

const { Router } = require('express');
const { body, query, validationResult } = require('express-validator');
const { mongoose } = require('../db/connection');
const Scan = require('../models/Scan');
const ScanLocation = require('../models/ScanLocation');
const requireAuth = require('../middleware/requireAuth');
const { scanLimiter } = require('../middleware/rateLimiter');
const { resolveGeoIp, getClientIp } = require('../services/geoIpService');

const router = Router();
const VALID_SCAN_TYPES = ['url', 'sms', 'email', 'upi'];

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
    // Generic summary fallback
  }
  return `${scanType}-scan`;
}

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
  body('indicators.*.id').optional().isString().isLength({ max: 80 }),
  body('indicators.*.label').optional().isString().isLength({ max: 200 }),
  body('indicators.*.weight').optional().isInt({ min: 0, max: 100 }),
  body('inputSummary').optional().isString().isLength({ max: 512 }),
  body('requireGps').optional().isBoolean().withMessage('requireGps must be a boolean'),
  body('location').optional().isObject().withMessage('location must be an object'),
  body('location.requireGps').optional().isBoolean(),
  body('location.gpsDenied').optional().isBoolean(),
  body('location.freshCapture').optional().isBoolean(),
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
  body('location.city').optional({ values: 'null' }).isString().trim().isLength({ max: 100 }),
  body('location.state').optional({ values: 'null' }).isString().trim().isLength({ max: 100 }),
  body('location.country').optional({ values: 'null' }).isString().trim().isLength({ max: 100 }),
  body('location.capturedAt').optional({ values: 'null' }).isString().trim().isLength({ max: 64 }),
  body('location.allowGeoIpFallback').optional().isBoolean(),
  body('location.consentGiven').optional().isBoolean(),
  body('location.consent')
    .optional()
    .custom((val) => typeof val === 'boolean' || val === 'granted' || val === 'denied')
    .withMessage('location.consent must be a boolean or "granted"/"denied"'),
  body('location.status')
    .optional()
    .customSanitizer((val) => (typeof val === 'string' ? val.trim().toLowerCase() : val))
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
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { scanType, riskScore, riskCategory, indicators } = req.body;
  const locationInput = req.body.location;
  const requireGps = req.body.requireGps === true || locationInput?.requireGps === true;
  const consentCheck = evaluateConsentState(locationInput);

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
  const sanitisedIndicators = (indicators ?? []).map(({ id, label, weight }) => ({
    id: id ?? null,
    label: label ?? null,
    weight: weight ?? 0,
  }));

  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Scan was not persisted.',
      });
    }

    const scanDoc = await Scan.create({
      userId: req.user.id,
      scanType,
      inputSummary: safeSummary,
      riskScore,
      riskCategory,
      indicators: sanitisedIndicators,
    });

    const scanId = String(scanDoc._id);
    let savedLocation = null;

    if (locationInput && typeof locationInput === 'object') {
      try {
        if (!consentCheck.isConsentValid) {
          // Zero location telemetry collected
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

          await ScanLocation.create({
            scanId: scanDoc._id,
            userId: req.user.id,
            latitude: locationInput.latitude,
            longitude: locationInput.longitude,
            accuracyMeters: accuracy,
            locationSource: 'GPS',
            city,
            state,
            region: state,
            country,
            capturedAt,
          });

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
          const clientIp = getClientIp(req);
          const geoResult = await resolveGeoIp(clientIp);

          if (geoResult && geoResult.latitude != null && geoResult.longitude != null) {
            await ScanLocation.create({
              scanId: scanDoc._id,
              userId: req.user.id,
              latitude: geoResult.latitude,
              longitude: geoResult.longitude,
              accuracyMeters: null,
              locationSource: 'GEO_IP',
              city: geoResult.city ?? null,
              state: geoResult.region ?? null,
              region: geoResult.region ?? null,
              country: geoResult.country ?? null,
              countryCode: geoResult.country_code ?? null,
              capturedAt: new Date(),
            });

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
        createdAt: scanDoc.createdAt.toISOString(),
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

// ── GET /api/scans ─────────────────────────────────────────────────

const listScansValidators = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100'),
  query('scanType')
    .optional()
    .isIn(VALID_SCAN_TYPES)
    .withMessage(`scanType filter must be one of: ${VALID_SCAN_TYPES.join(', ')}`),
];

router.get('/', requireAuth, listScansValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const page = Math.max(1, parseInt(req.query.page ?? '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '20', 10)));
  const skip = (page - 1) * limit;
  const scanTypeFilter = req.query.scanType ?? null;
  const userObjId = new mongoose.Types.ObjectId(req.user.id);

  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Configure MongoDB and restart the server.',
      });
    }

    const filter = scanTypeFilter
      ? { userId: userObjId, scanType: scanTypeFilter }
      : { userId: userObjId };

    const [rows, total, typeAgg, highRiskCount] = await Promise.all([
      Scan.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      Scan.countDocuments(filter),
      Scan.aggregate([
        { $match: { userId: userObjId } },
        { $group: { _id: '$scanType', cnt: { $sum: 1 } } },
      ]),
      Scan.countDocuments({ userId: userObjId, riskScore: { $gte: 60 } }),
    ]);

    const scanIds = rows.map((r) => r._id);
    const locations = scanIds.length
      ? await ScanLocation.find({ scanId: { $in: scanIds } }).lean()
      : [];
    const locMap = new Map(locations.map((l) => [String(l.scanId), l]));

    const byType = { url: 0, sms: 0, email: 0, upi: 0 };
    for (const item of typeAgg) {
      if (Object.prototype.hasOwnProperty.call(byType, item._id)) {
        byType[item._id] = item.cnt;
      }
    }

    return res.json({
      success: true,
      data: rows.map((row) => {
        const loc = locMap.get(String(row._id));
        return {
          id: String(row._id),
          scanType: row.scanType,
          inputSummary: row.inputSummary,
          riskScore: row.riskScore,
          riskCategory: row.riskCategory,
          indicators: Array.isArray(row.indicators) ? row.indicators : [],
          createdAt: row.createdAt,
          location: loc
            ? {
                id: String(loc._id),
                source: loc.locationSource,
                latitude: loc.latitude != null ? Number(loc.latitude) : null,
                longitude: loc.longitude != null ? Number(loc.longitude) : null,
                accuracyMeters: loc.accuracyMeters != null ? Number(loc.accuracyMeters) : null,
                city: loc.city ?? null,
                state: loc.state ?? loc.region ?? null,
                country: loc.country ?? null,
                countryCode: loc.countryCode ?? null,
                capturedAt: loc.capturedAt,
              }
            : null,
        };
      }),
      summary: {
        byType,
        highRiskCount,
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
        error: 'Database is unavailable. Configure MongoDB and restart the server.',
      });
    }
    return next(err);
  }
});

module.exports = router;
