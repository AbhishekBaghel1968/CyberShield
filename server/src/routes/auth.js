/**
 * CyberShield — Authentication Routes (MongoDB / Mongoose)
 *
 * POST /api/auth/register        — Create a new user account
 * POST /api/auth/login           — Authenticate and receive HttpOnly JWT cookie
 * POST /api/auth/logout          — Clear authentication cookie
 * GET  /api/auth/me              — Return current authenticated user
 * POST /api/auth/consent         — Grant or revoke one-time application location consent
 * POST /api/auth/admin-bootstrap — One-time admin promotion (env-gated)
 */

'use strict';

require('dotenv').config();

const { Router } = require('express');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { mongoose } = require('../db/connection');
const User = require('../models/User');
const requireAuth = require('../middleware/requireAuth');
const { authLimiter, registerLimiter, bootstrapLimiter } = require('../middleware/rateLimiter');

const router = Router();
const BCRYPT_ROUNDS = 12;
const GENERIC_AUTH_ERROR = 'Invalid email or password.';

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

function cookieOptions(env = process.env) {
  const isProd = env.NODE_ENV === 'production';
  const envSameSite = env.COOKIE_SAMESITE?.toLowerCase().trim();
  const sameSite = ['strict', 'lax', 'none'].includes(envSameSite)
    ? envSameSite
    : isProd
      ? 'strict'
      : 'lax';

  const secure = isProd ? true : env.COOKIE_SECURE === 'true' || sameSite === 'none';

  return {
    httpOnly: true,
    secure,
    sameSite,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

router.cookieOptions = cookieOptions;

// ── POST /api/auth/register ──────────────────────────────────────────────────

const registerValidators = [
  body('name')
    .isString()
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage('Name must be 2–120 characters.'),
  body('email')
    .customSanitizer((v) => (typeof v === 'string' ? v.trim().toLowerCase() : ''))
    .isEmail()
    .withMessage('A valid email address is required.'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters.'),
  body('locationConsent')
    .optional()
    .isBoolean()
    .withMessage('locationConsent must be a boolean.'),
];

router.post('/register', registerLimiter, registerValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { name, email, password } = req.body;
  const locationConsentGranted = req.body.locationConsent === true;

  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        error: 'Service temporarily unavailable. Please try again shortly.',
      });
    }

    const existing = await User.findOne({ email }).select('_id').lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const consentAt = locationConsentGranted ? new Date() : null;

    const created = await User.create({
      name: name.trim(),
      email,
      passwordHash,
      role: 'user',
      locationConsent: locationConsentGranted,
      locationConsentAt: consentAt,
    });

    return res.status(201).json({
      success: true,
      data: {
        id: String(created._id),
        name: created.name,
        email: created.email,
        role: created.role,
        locationConsent: created.locationConsent,
        locationConsentAt: created.locationConsentAt ? created.locationConsentAt.toISOString() : null,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email already exists.',
      });
    }
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Service temporarily unavailable. Please try again shortly.',
      });
    }
    return next(err);
  }
});

// ── POST /api/auth/login ─────────────────────────────────────────────────────

const loginValidators = [
  body('email')
    .customSanitizer((v) => (typeof v === 'string' ? v.trim().toLowerCase() : ''))
    .isEmail()
    .withMessage('A valid email address is required.'),
  body('password').notEmpty().withMessage('Password is required.'),
];

router.post('/login', authLimiter, loginValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { email, password } = req.body;

  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        error: 'Service temporarily unavailable. Please try again shortly.',
      });
    }

    const user = await User.findOne({ email }).lean();
    if (!user) {
      return res.status(401).json({ success: false, error: GENERIC_AUTH_ERROR });
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      return res.status(401).json({ success: false, error: GENERIC_AUTH_ERROR });
    }

    const token = jwt.sign(
      { sub: String(user._id), email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN ?? '7d', algorithm: 'HS256' }
    );

    res.cookie('token', token, cookieOptions());

    return res.json({
      success: true,
      data: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        locationConsent: Boolean(user.locationConsent),
        locationConsentAt: user.locationConsentAt ?? null,
      },
    });
  } catch (err) {
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Service temporarily unavailable. Please try again shortly.',
      });
    }
    return next(err);
  }
});

// ── POST /api/auth/logout ────────────────────────────────────────────────────

router.post('/logout', (_req, res) => {
  const { maxAge: _omit, ...clearOptions } = cookieOptions();
  res.clearCookie('token', clearOptions);
  return res.json({ success: true });
});

// ── GET /api/auth/me ─────────────────────────────────────────────────────────

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id)
      .select('_id name email role locationConsent locationConsentAt createdAt')
      .lean();

    if (!user) {
      return res.status(401).json({ success: false, error: 'User not found.' });
    }

    return res.json({
      success: true,
      data: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        locationConsent: Boolean(user.locationConsent),
        locationConsentAt: user.locationConsentAt ?? null,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Service temporarily unavailable. Please try again shortly.',
      });
    }
    return next(err);
  }
});

// ── POST /api/auth/consent ───────────────────────────────────────────────────

router.post(
  '/consent',
  requireAuth,
  [
    body('locationConsent')
      .isBoolean()
      .withMessage('locationConsent must be a boolean.'),
  ],
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ success: false, errors: errors.array() });
    }

    const granted = req.body.locationConsent === true;
    const now = granted ? new Date() : null;

    try {
      await User.findByIdAndUpdate(req.user.id, {
        $set: {
          locationConsent: granted,
          locationConsentAt: now,
        },
      });

      return res.json({
        success: true,
        data: {
          locationConsent: granted,
          locationConsentAt: now ? now.toISOString() : null,
          persistedIn: 'database',
        },
      });
    } catch (err) {
      if (isDbUnavailable(err)) {
        return res.status(503).json({
          success: false,
          error: 'Service temporarily unavailable. Please try again shortly.',
        });
      }
      return next(err);
    }
  }
);

// ── POST /api/auth/admin-bootstrap ───────────────────────────────────────────

router.post('/admin-bootstrap', bootstrapLimiter, async (req, res, next) => {
  const envSecret = process.env.ADMIN_BOOTSTRAP_SECRET;

  if (!envSecret || envSecret.trim() === '') {
    return res.status(410).json({
      success: false,
      error: 'Admin bootstrap is disabled. Set ADMIN_BOOTSTRAP_SECRET in server/.env to enable it.',
    });
  }

  const { bootstrapSecret, email } = req.body ?? {};

  if (!bootstrapSecret || typeof bootstrapSecret !== 'string') {
    return res.status(403).json({
      success: false,
      error: 'Invalid bootstrap secret.',
    });
  }

  const inputBuffer = Buffer.from(String(bootstrapSecret));
  const expectedBuffer = Buffer.from(String(envSecret));
  const isMatch =
    inputBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(inputBuffer, expectedBuffer);

  if (!isMatch) {
    return res.status(403).json({
      success: false,
      error: 'Invalid bootstrap secret.',
    });
  }

  if (!email || typeof email !== 'string') {
    return res.status(422).json({
      success: false,
      error: 'A valid email address is required.',
    });
  }

  const normalised = email.trim().toLowerCase();

  try {
    const user = await User.findOne({ email: normalised });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: `No user found with email: ${normalised}`,
      });
    }

    if (user.role === 'admin') {
      return res.json({
        success: true,
        message: `User ${normalised} is already an admin.`,
      });
    }

    user.role = 'admin';
    await user.save();

    return res.json({
      success: true,
      message: `User ${normalised} has been promoted to admin. Remove ADMIN_BOOTSTRAP_SECRET from .env to disable this endpoint.`,
    });
  } catch (err) {
    if (isDbUnavailable(err)) {
      return res.status(503).json({
        success: false,
        error: 'Service temporarily unavailable.',
      });
    }
    return next(err);
  }
});

module.exports = router;
