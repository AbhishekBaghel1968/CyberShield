/**
 * CyberShield Phase 5.7 — Request Correlation & Duration Logger Middleware
 *
 * Attaches a unique request correlation ID (X-Request-Id) to incoming requests
 * and logs the HTTP method, path, response status code, and duration in ms.
 */

'use strict';

const crypto = require('crypto');
const logger = require('../utils/logger');

function requestLogger(req, res, next) {
  // Use sanitized incoming X-Request-Id or generate a fresh UUID v4 to prevent log injection
  const incomingId = req.headers['x-request-id'];
  const requestId =
    typeof incomingId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(incomingId)
      ? incomingId
      : crypto.randomUUID();
  req.id = requestId;
  res.setHeader('X-Request-Id', requestId);

  const start = process.hrtime.bigint();

  res.on('finish', () => {
    const end = process.hrtime.bigint();
    const durationMs = Number(end - start) / 1e6;

    const logMeta = {
      requestId,
      method: req.method,
      path: req.originalUrl || req.url,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
    };

    if (res.statusCode >= 500) {
      logger.error(`HTTP ${req.method} ${logMeta.path} completed with error`, logMeta);
    } else if (res.statusCode >= 400) {
      logger.warn(`HTTP ${req.method} ${logMeta.path} warning response`, logMeta);
    } else {
      logger.info(`HTTP ${req.method} ${logMeta.path}`, logMeta);
    }
  });

  next();
}

module.exports = requestLogger;
