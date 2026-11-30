/**
 * CyberShield — Admin Dashboard Router (MongoDB / Mongoose)
 *
 * Guarded by requireAuth + requireAdmin at router root.
 * Never exposes passwordHash. Escapes regex inputs safely.
 */

'use strict';

const { Router } = require('express');
const { query: checkQuery, validationResult } = require('express-validator');
const { mongoose } = require('../db/connection');
const User = require('../models/User');
const Scan = require('../models/Scan');
const ScanLocation = require('../models/ScanLocation');
const FraudIncident = require('../models/FraudIncident');
const requireAuth = require('../middleware/requireAuth');
const requireAdmin = require('../middleware/requireAdmin');

const router = Router();
router.use(requireAuth, requireAdmin);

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

function scoreToCategory(score, fallback) {
  if (typeof score === 'number' && !Number.isNaN(score)) {
    if (score >= 60) return 'High Risk Indicators';
    if (score >= 30) return 'Suspicious';
    return 'Low Risk Indicators';
  }
  return fallback || 'Low Risk Indicators';
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildRiskScoreFilter(riskCategory) {
  if (riskCategory === 'High Risk Indicators') return { $gte: 60 };
  if (riskCategory === 'Suspicious') return { $gte: 30, $lt: 60 };
  if (riskCategory === 'Low Risk Indicators') return { $lt: 30 };
  return null;
}

function buildPeriodSince(period) {
  const now = Date.now();
  if (period === '24h') return new Date(now - 24 * 60 * 60 * 1000);
  if (period === '7d') return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (period === '30d') return new Date(now - 30 * 24 * 60 * 60 * 1000);
  return null;
}

// ── 1. GET /api/admin/stats ──────────────────────────────────────────────────

router.get('/stats', async (_req, res, next) => {
  try {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [totalUsers, totalScans, highRiskScans, scansLast24h, typeAgg, riskAgg] =
      await Promise.all([
        User.countDocuments({}),
        Scan.countDocuments({}),
        Scan.countDocuments({ riskScore: { $gte: 60 } }),
        Scan.countDocuments({ createdAt: { $gte: since24h } }),
        Scan.aggregate([{ $group: { _id: '$scanType', count: { $sum: 1 } } }]),
        Scan.aggregate([
          {
            $group: {
              _id: {
                $cond: [
                  { $gte: ['$riskScore', 60] },
                  'High Risk Indicators',
                  { $cond: [{ $gte: ['$riskScore', 30] }, 'Suspicious', 'Low Risk Indicators'] },
                ],
              },
              count: { $sum: 1 },
            },
          },
        ]),
      ]);

    const byType = { url: 0, sms: 0, email: 0, upi: 0 };
    for (const row of typeAgg) {
      if (row._id in byType) byType[row._id] = row.count;
    }

    const byRisk = {
      'Low Risk Indicators': 0,
      'Suspicious': 0,
      'High Risk Indicators': 0,
    };
    for (const row of riskAgg) {
      if (row._id in byRisk) byRisk[row._id] = row.count;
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
  checkQuery('page').optional().isInt({ min: 1 }).withMessage('page must be a positive integer'),
  checkQuery('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100'),
  checkQuery('search').optional().isString().trim().isLength({ max: 120 }),
  checkQuery('role').optional().isIn(['user', 'admin']).withMessage("role must be 'user' or 'admin'"),
];

router.get('/users', listUsersValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const page = Math.max(1, parseInt(req.query.page ?? '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '20', 10)));
  const skip = (page - 1) * limit;
  const search = req.query.search ? req.query.search.trim() : null;
  const roleFilter = req.query.role ? req.query.role.trim() : null;

  try {
    const filter = {};
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: rx }, { email: rx }];
    }
    if (roleFilter) {
      filter.role = roleFilter;
    }

    const [total, rows] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select('_id name email role createdAt')
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const userIds = rows.map((u) => u._id);
    const scanCounts = userIds.length
      ? await Scan.aggregate([
          { $match: { userId: { $in: userIds } } },
          { $group: { _id: '$userId', cnt: { $sum: 1 } } },
        ])
      : [];
    const countMap = new Map(scanCounts.map((c) => [String(c._id), c.cnt]));

    return res.json({
      success: true,
      data: rows.map((u) => ({
        id: String(u._id),
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.createdAt,
        scanCount: countMap.get(String(u._id)) ?? 0,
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
  checkQuery('page').optional().isInt({ min: 1 }),
  checkQuery('limit').optional().isInt({ min: 1, max: 100 }),
  checkQuery('scanType').optional().isIn(VALID_SCAN_TYPES),
  checkQuery('riskCategory').optional().isString().trim().isLength({ max: 50 }),
  checkQuery('userId').optional().isMongoId().withMessage('userId must be a valid ID'),
  checkQuery('period').optional().isIn(['24h', '7d', '30d']),
];

router.get('/scans', listAdminScansValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const page = Math.max(1, parseInt(req.query.page ?? '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '20', 10)));
  const skip = (page - 1) * limit;

  const scanType = req.query.scanType ?? null;
  const riskCategory = req.query.riskCategory ? req.query.riskCategory.trim() : null;
  const userId = req.query.userId ? req.query.userId.trim() : null;
  const period = req.query.period ? req.query.period.trim() : null;

  try {
    const filter = {};
    if (scanType) filter.scanType = scanType;
    if (userId) filter.userId = new mongoose.Types.ObjectId(userId);
    const since = buildPeriodSince(period);
    if (since) filter.createdAt = { $gte: since };

    if (riskCategory) {
      const scoreCond = buildRiskScoreFilter(riskCategory);
      if (scoreCond) {
        filter.riskScore = scoreCond;
      } else {
        filter.riskCategory = riskCategory;
      }
    }

    const [total, rows] = await Promise.all([
      Scan.countDocuments(filter),
      Scan.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    ]);

    const userIds = [...new Set(rows.map((s) => s.userId).filter(Boolean).map(String))];
    const scanIds = rows.map((s) => s._id);

    const [users, locations] = await Promise.all([
      userIds.length ? User.find({ _id: { $in: userIds } }).select('_id name email').lean() : [],
      scanIds.length ? ScanLocation.find({ scanId: { $in: scanIds } }).lean() : [],
    ]);

    const userMap = new Map(users.map((u) => [String(u._id), u]));
    const locMap = new Map(locations.map((l) => [String(l.scanId), l]));

    return res.json({
      success: true,
      data: rows.map((s) => {
        const u = s.userId ? userMap.get(String(s.userId)) : null;
        const loc = locMap.get(String(s._id));
        return {
          id: String(s._id),
          userId: s.userId ? String(s.userId) : null,
          userName: u?.name ?? null,
          userEmail: u?.email ?? null,
          scanType: s.scanType,
          inputSummary: s.inputSummary,
          riskScore: s.riskScore,
          riskCategory: scoreToCategory(s.riskScore, s.riskCategory),
          indicators: Array.isArray(s.indicators) ? s.indicators : [],
          createdAt: s.createdAt,
          location: loc
            ? {
                id: String(loc._id),
                source: loc.locationSource,
                latitude: loc.latitude != null ? Number(loc.latitude) : null,
                longitude: loc.longitude != null ? Number(loc.longitude) : null,
                accuracyMeters: loc.accuracyMeters != null ? Number(loc.accuracyMeters) : null,
                city: loc.city ?? null,
                region: loc.region ?? loc.state ?? null,
                country: loc.country ?? null,
                countryCode: loc.countryCode ?? null,
                capturedAt: loc.capturedAt,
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

// ── 4. GET /api/admin/analytics ──────────────────────────────────────────────

const analyticsValidators = [
  checkQuery('days').optional().isInt({ min: 1, max: 90 }).withMessage('days must be an integer between 1 and 90'),
];

router.get('/analytics', analyticsValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const days = Math.min(90, Math.max(1, parseInt(req.query.days ?? '30', 10)));
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  try {
    const [dailyRows, periodTotalScans, periodHighRiskCount, avgRows] = await Promise.all([
      Scan.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            scanCount: { $sum: 1 },
            highRiskCount: {
              $sum: { $cond: [{ $gte: ['$riskScore', 60] }, 1, 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Scan.countDocuments({ createdAt: { $gte: since } }),
      Scan.countDocuments({ createdAt: { $gte: since }, riskScore: { $gte: 60 } }),
      Scan.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: '$scanType',
            avgRiskScore: { $avg: '$riskScore' },
            totalScans: { $sum: 1 },
          },
        },
      ]),
    ]);

    const avgMap = new Map(
      avgRows.map((r) => [
        r._id,
        {
          scanType: r._id,
          avgRiskScore: Number((r.avgRiskScore ?? 0).toFixed(1)),
          totalScans: r.totalScans ?? 0,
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
          date: r._id,
          scanCount: r.scanCount ?? 0,
          highRiskCount: r.highRiskCount ?? 0,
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

// ── 5. GET /api/admin/locations ──────────────────────────────────────────────

const adminLocationsValidators = [
  checkQuery('source').optional().isIn(['GPS', 'GEO_IP']),
  checkQuery('riskCategory').optional().isString().trim().isLength({ max: 50 }),
  checkQuery('scanType').optional().isIn(VALID_SCAN_TYPES),
  checkQuery('city').optional().isString().trim().isLength({ max: 100 }),
  checkQuery('state').optional().isString().trim().isLength({ max: 100 }),
  checkQuery('startDate').optional().isISO8601(),
  checkQuery('endDate').optional().isISO8601(),
  checkQuery('period').optional().isIn(['24h', '7d', '30d']),
  checkQuery('page').optional().isInt({ min: 1 }),
  checkQuery('limit').optional().isInt({ min: 1, max: 100 }),
];

router.get('/locations', adminLocationsValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const page = Math.max(1, parseInt(req.query.page ?? '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '50', 10)));
  const skip = (page - 1) * limit;

  const source = req.query.source ? req.query.source.trim() : null;
  const riskCategory = req.query.riskCategory ? req.query.riskCategory.trim() : null;
  const scanType = req.query.scanType ? req.query.scanType.trim() : null;
  const city = req.query.city ? req.query.city.trim() : null;
  const state = req.query.state ? req.query.state.trim() : null;
  const startDate = req.query.startDate ? String(req.query.startDate).slice(0, 10) : null;
  const endDate = req.query.endDate ? String(req.query.endDate).slice(0, 10) : null;
  const period = req.query.period ? req.query.period.trim() : null;

  try {
    const locMatch = {};
    if (source) locMatch.locationSource = source;
    if (city) locMatch.city = new RegExp(escapeRegex(city), 'i');
    if (state) {
      const rx = new RegExp(escapeRegex(state), 'i');
      locMatch.$or = [{ state: rx }, { region: rx }];
    }
    if (startDate || endDate) {
      locMatch.capturedAt = {};
      if (startDate) locMatch.capturedAt.$gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) locMatch.capturedAt.$lte = new Date(`${endDate}T23:59:59.999Z`);
    }

    const scanMatch = {};
    if (scanType) scanMatch['scan.scanType'] = scanType;
    const since = buildPeriodSince(period);
    if (since) scanMatch['scan.createdAt'] = { $gte: since };
    if (riskCategory) {
      const scoreCond = buildRiskScoreFilter(riskCategory);
      if (scoreCond) {
        scanMatch['scan.riskScore'] = scoreCond;
      } else {
        scanMatch['scan.riskCategory'] = riskCategory;
      }
    }

    const basePipeline = [
      ...(Object.keys(locMatch).length ? [{ $match: locMatch }] : []),
      {
        $lookup: {
          from: 'scans',
          localField: 'scanId',
          foreignField: '_id',
          as: 'scan',
        },
      },
      { $unwind: '$scan' },
      ...(Object.keys(scanMatch).length ? [{ $match: scanMatch }] : []),
    ];

    const [facetResult, globalLocStats] = await Promise.all([
      ScanLocation.aggregate([
        ...basePipeline,
        { $sort: { capturedAt: -1, _id: -1 } },
        {
          $facet: {
            meta: [{ $count: 'total' }],
            rows: [
              { $skip: skip },
              { $limit: limit },
              {
                $lookup: {
                  from: 'users',
                  let: { uid: { $ifNull: ['$userId', '$scan.userId'] } },
                  pipeline: [
                    { $match: { $expr: { $eq: ['$_id', '$$uid'] } } },
                    { $project: { _id: 1, name: 1, email: 1 } },
                  ],
                  as: 'user',
                },
              },
              { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
            ],
          },
        },
      ]),
      ScanLocation.aggregate([
        {
          $lookup: {
            from: 'scans',
            localField: 'scanId',
            foreignField: '_id',
            as: 'scan',
          },
        },
        { $unwind: '$scan' },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            gpsCount: { $sum: { $cond: [{ $eq: ['$locationSource', 'GPS'] }, 1, 0] } },
            geoIpCount: { $sum: { $cond: [{ $eq: ['$locationSource', 'GEO_IP'] }, 1, 0] } },
            highRiskCount: { $sum: { $cond: [{ $gte: ['$scan.riskScore', 60] }, 1, 0] } },
          },
        },
      ]),
    ]);

    const total = facetResult[0]?.meta?.[0]?.total ?? 0;
    const rows = facetResult[0]?.rows ?? [];
    const gStats = globalLocStats[0] ?? {};

    return res.json({
      success: true,
      data: rows.map((r) => ({
        id: String(r._id),
        scanId: String(r.scanId),
        userId: r.userId ? String(r.userId) : r.scan?.userId ? String(r.scan.userId) : null,
        source: r.locationSource,
        locationType: 'SCAN_LOCATION',
        latitude: r.latitude != null ? Number(r.latitude) : null,
        longitude: r.longitude != null ? Number(r.longitude) : null,
        accuracyMeters: r.accuracyMeters != null ? Number(r.accuracyMeters) : null,
        city: r.city ?? null,
        state: r.state ?? r.region ?? null,
        region: r.region ?? r.state ?? null,
        country: r.country ?? null,
        countryCode: r.countryCode ?? null,
        capturedAt: r.capturedAt,
        scanType: r.scan?.scanType ?? null,
        riskScore: r.scan?.riskScore ?? 0,
        riskCategory: scoreToCategory(r.scan?.riskScore, r.scan?.riskCategory),
        inputSummary: r.scan?.inputSummary ?? '',
        scanCreatedAt: r.scan?.createdAt ?? null,
        userName: r.user?.name ?? null,
        userEmail: r.user?.email ?? null,
      })),
      stats: {
        total: gStats.total ?? 0,
        gpsCount: gStats.gpsCount ?? 0,
        geoIpCount: gStats.geoIpCount ?? 0,
        highRiskCount: gStats.highRiskCount ?? 0,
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
        error: 'Database is unavailable. Please try again shortly.',
      });
    }
    return next(err);
  }
});

// ── 6. GET /api/admin/incidents ──────────────────────────────────────────────

const adminIncidentsValidators = [
  checkQuery('city').optional().isString().trim().isLength({ max: 100 }),
  checkQuery('state').optional().isString().trim().isLength({ max: 100 }),
  checkQuery('fraudCategory').optional().isString().trim().isLength({ max: 80 }),
  checkQuery('scanType').optional().isIn(VALID_SCAN_TYPES),
  checkQuery('riskCategory').optional().isString().trim().isLength({ max: 50 }),
  checkQuery('startDate').optional().isISO8601(),
  checkQuery('endDate').optional().isISO8601(),
  checkQuery('hasCoordinates').optional().isIn(['true', 'false']),
  checkQuery('page').optional().isInt({ min: 1 }),
  checkQuery('limit').optional().isInt({ min: 1, max: 100 }),
];

router.get('/incidents', adminIncidentsValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const page = Math.max(1, parseInt(req.query.page ?? '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '50', 10)));
  const skip = (page - 1) * limit;

  const city = req.query.city ? req.query.city.trim() : null;
  const state = req.query.state ? req.query.state.trim() : null;
  const fraudCategory = req.query.fraudCategory ? req.query.fraudCategory.trim() : null;
  const scanType = req.query.scanType ? req.query.scanType.trim() : null;
  const riskCategory = req.query.riskCategory ? req.query.riskCategory.trim() : null;
  const startDate = req.query.startDate ? String(req.query.startDate).slice(0, 10) : null;
  const endDate = req.query.endDate ? String(req.query.endDate).slice(0, 10) : null;
  const hasCoordinates = req.query.hasCoordinates ?? null;

  try {
    const incMatch = {};
    if (city) incMatch.incidentCity = new RegExp(escapeRegex(city), 'i');
    if (state) incMatch.incidentState = new RegExp(escapeRegex(state), 'i');
    if (fraudCategory) incMatch.fraudCategory = fraudCategory;
    if (startDate || endDate) {
      incMatch.incidentDate = {};
      if (startDate) incMatch.incidentDate.$gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) incMatch.incidentDate.$lte = new Date(`${endDate}T23:59:59.999Z`);
    }
    if (hasCoordinates === 'true') {
      incMatch.approxLatitude = { $ne: null };
      incMatch.approxLongitude = { $ne: null };
    } else if (hasCoordinates === 'false') {
      incMatch.$or = [{ approxLatitude: null }, { approxLongitude: null }];
    }

    const scanPostMatch = {};
    if (scanType) scanPostMatch['scan.scanType'] = scanType;
    if (riskCategory) {
      const scoreCond = buildRiskScoreFilter(riskCategory);
      if (scoreCond) {
        scanPostMatch['scan.riskScore'] = scoreCond;
      } else {
        scanPostMatch['scan.riskCategory'] = riskCategory;
      }
    }

    const [facetResult, globalStats] = await Promise.all([
      FraudIncident.aggregate([
        ...(Object.keys(incMatch).length ? [{ $match: incMatch }] : []),
        {
          $lookup: {
            from: 'scans',
            localField: 'scanId',
            foreignField: '_id',
            as: 'scan',
          },
        },
        { $unwind: { path: '$scan', preserveNullAndEmptyArrays: true } },
        ...(Object.keys(scanPostMatch).length ? [{ $match: scanPostMatch }] : []),
        { $sort: { createdAt: -1, _id: -1 } },
        {
          $facet: {
            meta: [{ $count: 'total' }],
            rows: [
              { $skip: skip },
              { $limit: limit },
              {
                $lookup: {
                  from: 'users',
                  localField: 'userId',
                  foreignField: '_id',
                  as: 'user',
                },
              },
              { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
              {
                $lookup: {
                  from: 'scan_locations',
                  localField: 'scanId',
                  foreignField: 'scanId',
                  as: 'scanLoc',
                },
              },
              { $unwind: { path: '$scanLoc', preserveNullAndEmptyArrays: true } },
            ],
          },
        },
      ]),
      FraudIncident.aggregate([
        {
          $lookup: {
            from: 'scans',
            localField: 'scanId',
            foreignField: '_id',
            as: 'scan',
          },
        },
        { $unwind: { path: '$scan', preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            mappedCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $ne: ['$approxLatitude', null] },
                      { $ne: ['$approxLongitude', null] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            unverifiedCount: {
              $sum: {
                $cond: [{ $eq: ['$verificationStatus', 'USER_REPORTED_UNVERIFIED'] }, 1, 0],
              },
            },
            linkedScanCount: {
              $sum: { $cond: [{ $ne: ['$scanId', null] }, 1, 0] },
            },
            highRiskLinkedCount: {
              $sum: { $cond: [{ $gte: ['$scan.riskScore', 60] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    const total = facetResult[0]?.meta?.[0]?.total ?? 0;
    const rows = facetResult[0]?.rows ?? [];
    const gStats = globalStats[0] ?? {};

    return res.json({
      success: true,
      data: rows.map((r) => ({
        id: String(r._id),
        userId: String(r.userId),
        userName: r.user?.name ?? null,
        userEmail: r.user?.email ?? null,
        scanId: r.scanId ? String(r.scanId) : null,
        locationType: 'REPORTED_FRAUD_LOCATION',
        verificationStatus: r.verificationStatus,
        verificationLabel:
          r.verificationStatus === 'REVIEWED'
            ? 'Reviewed by team (user-reported)'
            : 'Reported by user — not independently verified',
        incidentCity: r.incidentCity ?? null,
        incidentState: r.incidentState ?? null,
        incidentCountry: r.incidentCountry ?? null,
        approxLatitude: r.approxLatitude != null ? Number(r.approxLatitude) : null,
        approxLongitude: r.approxLongitude != null ? Number(r.approxLongitude) : null,
        incidentDate: r.incidentDate,
        fraudCategory: r.fraudCategory,
        transactionRef: r.transactionRef ?? null,
        description: r.description,
        createdAt: r.createdAt,
        linkedScan: r.scanId && r.scan
          ? {
              id: String(r.scanId),
              scanType: r.scan.scanType,
              riskScore: r.scan.riskScore,
              riskCategory: scoreToCategory(r.scan.riskScore, r.scan.riskCategory),
              inputSummary: r.scan.inputSummary,
            }
          : null,
        linkedScanLocation:
          r.scanId && r.scanLoc && r.scanLoc.latitude != null && r.scanLoc.longitude != null
            ? {
                source: r.scanLoc.locationSource,
                latitude: Number(r.scanLoc.latitude),
                longitude: Number(r.scanLoc.longitude),
                city: r.scanLoc.city ?? null,
                state: r.scanLoc.state ?? r.scanLoc.region ?? null,
                country: r.scanLoc.country ?? null,
              }
            : null,
      })),
      stats: {
        total: gStats.total ?? 0,
        mappedCount: gStats.mappedCount ?? 0,
        unverifiedCount: gStats.unverifiedCount ?? 0,
        linkedScanCount: gStats.linkedScanCount ?? 0,
        highRiskLinkedCount: gStats.highRiskLinkedCount ?? 0,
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
        error: 'Database is unavailable. Please try again shortly.',
      });
    }
    return next(err);
  }
});

module.exports = router;
