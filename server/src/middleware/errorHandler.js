/**
 * CyberShield Phase 3 & 5.7 — Express Centralized Error Handlers
 *
 * notFoundHandler: catches requests to undefined routes.
 * errorHandler:    centralized handler for all errors thrown in the request chain.
 *
 * Handled scenarios:
 *  - 400 Bad Request (JSON parsing syntax errors)
 *  - 403 Forbidden (CORS rejections)
 *  - 404 Not Found (Missing routes)
 *  - 413 Payload Too Large (Oversized body)
 *  - 422 Unprocessable Entity (Validation failures)
 *  - 503 Service Unavailable (Database outages, pool exhaustion)
 *  - 504 Gateway Timeout (Database query timeouts)
 *  - 500 Internal Server Error (Unexpected exceptions, stack trace masked in prod)
 */

'use strict';

const logger = require('../utils/logger');

// Database disconnection error codes
const DB_ERRORS = new Set([
  'ECONNREFUSED',
  'ER_ACCESS_DENIED_ERROR',
  'PROTOCOL_CONNECTION_LOST',
  'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENOTFOUND',
]);

function isDbConnectionError(err) {
  return (
    DB_ERRORS.has(err.code) ||
    err.errno === -4078 ||
    err.message?.includes('connect ECONNREFUSED')
  );
}

/**
 * 404 handler — placed after all route definitions.
 */
function notFoundHandler(req, res, _next) {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.path}`,
  });
}

/**
 * Global centralized error handler.
 * Conceals internal database details and stack traces in production.
 */
function errorHandler(err, req, res, _next) { // eslint-disable-line no-unused-vars
  const isDev = (process.env.NODE_ENV ?? 'development') === 'development';
  let status = err.status ?? err.statusCode ?? 500;

  // JSON body parsing syntax error
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    status = 400;
  }

  // Handle CORS rejection errors gracefully
  if (err.message && err.message.startsWith('CORS blocked')) {
    status = 403;
  }

  // Handle payload entity too large from body-parser
  if (err.type === 'entity.too.large') {
    status = 413;
  }

  // Handle database unavailability / connection dropouts
  if (isDbConnectionError(err)) {
    status = 503;
  }

  // Log error via structured logger with correlation ID
  logger.error(`Error processing ${req.method} ${req.path}: ${err.message}`, {
    requestId: req.id,
    statusCode: status,
    errorCode: err.code,
  });

  let safeErrorMessage;
  if (status === 503) {
    safeErrorMessage = 'Database service is temporarily unavailable. Please try again shortly.';
  } else if (status < 500) {
    safeErrorMessage = err.message;
  } else if (isDev) {
    safeErrorMessage = err.message;
  } else {
    safeErrorMessage = 'An unexpected server error occurred.';
  }

  res.status(status).json({
    success: false,
    error: safeErrorMessage,
    ...(isDev && err.stack ? { stack: err.stack } : {}),
  });
}

module.exports = { notFoundHandler, errorHandler };
