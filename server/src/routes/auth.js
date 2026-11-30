/**
 * CyberShield Phase 4 — Authentication Routes
 *
 * POST /api/auth/register       — Create a new user account
 * POST /api/auth/login          — Authenticate and receive HttpOnly cookie
 * POST /api/auth/logout         — Clear authentication cookie
 * GET  /api/auth/me             — Return current authenticated user
 * POST /api/auth/admin-bootstrap — One-time admin promotion (env-gated)
 *
 * Security notes:
 *  - Passwords are NEVER stored or logged in plaintext.
 *  - JWT is stored in an HttpOnly cookie — never exposed to JavaScript.
 *  - Login errors are generic to prevent email enumeration.
 *  - role field is NEVER accepted from registration requests.
 *  - All inputs are validated with express-validator before processing.
 */

'use strict';

require('dotenv').config();

const { Router } = require('express');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { query: dbQuery } = require('../db/connection');
const requireAuth = require('../middleware/requireAuth');
const { authLimiter, registerLimiter, bootstrapLimiter } = require('../middleware/rateLimiter');

const router = Router();

const BCRYPT_ROUNDS = 12;

// Generic error prevents email enumeration attacks
const GENERIC_AUTH_ERROR = 'Invalid email or password.';

// DB unavailability codes — same pattern as scans.js
const DB_ERRORS = new Set(['ECONNREFUSED', 'ER_ACCESS_DENIED_ERROR', 'PROTOCOL_CONNECTION_LOST']);

function isDbUnavailable(err) {
  return DB_ERRORS.has(err.code) || err.errno === -4078;
}

/**
 * Returns cookie options appropriate for the current environment.
 *  - production: strictly enforces secure=true (HTTPS mandatory) and defaults to sameSite=strict.
 *  - staging:    masks debug errors cleanly while permitting COOKIE_SECURE=false on local HTTP staging.
 *  - dev/test:   defaults to secure=false, sameSite=lax (http on localhost works).
 *  - SameSite=None always requires secure=true.
 */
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
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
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

  // Silently discard role — public registration can never set role
];

router.post('/register', registerLimiter, registerValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { name, email, password } = req.body;

  try {
    // Duplicate email check
    const [existing] = await dbQuery(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );
    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email already exists.',
      });
    }

    // Hash password — BCRYPT_ROUNDS=12 is intentionally slow
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    // Insert — role always 'user', never taken from request body
    const [result] = await dbQuery(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, 'user')`,
      [name.trim(), email, passwordHash]
    );

    return res.status(201).json({
      success: true,
      data: {
        id: result.insertId,
        name: name.trim(),
        email,
        role: 'user',
        createdAt: new Date().toISOString(),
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

// ── POST /api/auth/login ─────────────────────────────────────────────────────

const loginValidators = [
  body('email')
    .customSanitizer((v) => (typeof v === 'string' ? v.trim().toLowerCase() : ''))
    .isEmail()
    .withMessage('A valid email address is required.'),

  body('password')
    .notEmpty()
    .withMessage('Password is required.'),
];

router.post('/login', authLimiter, loginValidators, async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { email, password } = req.body;

  try {
    const [rows] = await dbQuery(
      'SELECT id, name, email, password_hash, role FROM users WHERE email = ?',
      [email]
    );

    // Generic error — same message whether email missing or password wrong
    if (!rows.length) {
      return res.status(401).json({ success: false, error: GENERIC_AUTH_ERROR });
    }

    const user = rows[0];
    const passwordValid = await bcrypt.compare(password, user.password_hash);

    if (!passwordValid) {
      return res.status(401).json({ success: false, error: GENERIC_AUTH_ERROR });
    }

    // Sign JWT — payload contains identity fields only
    const token = jwt.sign(
      { sub: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN ?? '7d', algorithm: 'HS256' }
    );

    // Set HttpOnly cookie — JWT never appears in the response body
    res.cookie('token', token, cookieOptions());

    return res.json({
      success: true,
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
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

router.post('/logout', (req, res) => {
  // Clear the cookie using identical attributes to login, omitting maxAge
  const { maxAge: _omit, ...clearOptions } = cookieOptions();
  res.clearCookie('token', clearOptions);
  return res.json({ success: true });
});

// ── GET /api/auth/me ─────────────────────────────────────────────────────────

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const [rows] = await dbQuery(
      'SELECT id, name, email, role, created_at FROM users WHERE id = ?',
      [req.user.id]
    );

    if (!rows.length) {
      return res.status(401).json({ success: false, error: 'User not found.' });
    }

    const user = rows[0];
    return res.json({
      success: true,
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.created_at,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// ── POST /api/auth/admin-bootstrap ───────────────────────────────────────────
//
// One-time endpoint to promote an existing user to admin.
// ONLY active when ADMIN_BOOTSTRAP_SECRET is set in server/.env.
// Steps:
//   1. Set ADMIN_BOOTSTRAP_SECRET=<your-one-time-secret> in server/.env
//   2. Register a normal user account first
//   3. Call this endpoint with { bootstrapSecret, email }
//   4. Remove ADMIN_BOOTSTRAP_SECRET from .env (or leave blank to disable)
//
// This design avoids hardcoded admin credentials.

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

  // Constant-time comparison to prevent timing side-channel attacks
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
    const [rows] = await dbQuery(
      'SELECT id, email, role FROM users WHERE email = ?',
      [normalised]
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        error: `No user found with email: ${normalised}`,
      });
    }

    if (rows[0].role === 'admin') {
      return res.json({
        success: true,
        message: `User ${normalised} is already an admin.`,
      });
    }

    await dbQuery("UPDATE users SET role = 'admin' WHERE id = ?", [rows[0].id]);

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
