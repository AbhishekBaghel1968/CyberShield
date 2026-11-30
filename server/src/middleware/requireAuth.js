/**
 * CyberShield — requireAuth Middleware (MongoDB)
 *
 * Reads the HttpOnly `token` cookie, verifies the JWT, then queries MongoDB
 * to confirm the user still exists.
 */

'use strict';

require('dotenv').config();

const jwt = require('jsonwebtoken');
const { mongoose } = require('../db/connection');
const User = require('../models/User');

function isDbUnavailable(err) {
  if (!err) return false;
  return (
    err.name === 'MongoNetworkError' ||
    err.name === 'MongoServerSelectionError' ||
    err.name === 'MongooseServerSelectionError' ||
    err.code === 'ECONNREFUSED' ||
    err.code === 'ETIMEDOUT' ||
    mongoose.connection.readyState !== 1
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
  if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
    return res.status(401).json({
      success: false,
      error: 'Invalid authentication token.',
    });
  }

  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Please try again shortly.',
      });
    }

    const user = await User.findById(userId).select('_id email role').lean();

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User account not found.',
      });
    }

    req.user = {
      id: String(user._id),
      email: user.email,
      role: user.role,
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
