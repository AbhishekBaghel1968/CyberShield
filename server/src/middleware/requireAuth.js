/**
 * CyberShield Phase 4 — requireAuth Middleware
 *
 * Reads the HttpOnly `token` cookie, verifies the JWT, then queries the
 * database to confirm the user still exists.
 *
 * On success:  sets req.user = { id, email, role } and calls next().
 * On failure:  responds with 401 JSON — never redirects.
 *
 * Usage: router.get('/protected', requireAuth, handler)
 *        router.post('/protected', requireAuth, requireAdmin, handler)
 */

'use strict';

require('dotenv').config();

const jwt = require('jsonwebtoken');
const { query } = require('../db/connection');

// DB unavailability error codes — consistent with auth.js & scans.js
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

async function requireAuth(req, res, next) {
  const token = req.cookies?.token;

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required. Please log in.',
    });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        error: 'Session expired. Please log in again.',
      });
    }
    return res.status(401).json({
      success: false,
      error: 'Invalid authentication token.',
    });
  }

  const userId = payload.sub || payload.id;
  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Invalid authentication token.',
    });
  }

  // Validate user still exists in the database
  try {
    const [rows] = await query(
      'SELECT id, email, role FROM users WHERE id = ?',
      [userId]
    );

    if (!rows.length) {
      return res.status(401).json({
        success: false,
        error: 'User account not found.',
      });
    }

    req.user = {
      id: rows[0].id,
      email: rows[0].email,
      role: rows[0].role,
    };

    return next();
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

requireAuth.isDbUnavailable = isDbUnavailable;

module.exports = requireAuth;
