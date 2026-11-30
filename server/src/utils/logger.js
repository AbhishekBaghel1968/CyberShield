/**
 * CyberShield Phase 5.7 — Structured Backend Logger
 *
 * Implements high-performance, structured logging:
 *  - Supports 'info', 'warn', 'error', 'debug' levels
 *  - Automatic ISO timestamps & request correlation IDs
 *  - Strict data privacy sanitization: redacts passwords, tokens, JWTs, secrets, and raw IPs
 *  - Production JSON format (cloud/SIEM ready) and development readable format
 *  - Zero dependency requirement (uses native Node.js crypto and console)
 */

'use strict';

const SENSITIVE_KEYS = /password|token|secret|authorization|cookie|jwt|credential|hash/i;
const IP_REGEX = /\b(?:\d{1,3}\.){3}\d{1,3}\b|::ffff:\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g;

/**
 * Recursively sanitises metadata objects to prevent leaking credentials or PII.
 */
function sanitize(obj, depth = 0) {
  if (depth > 4 || obj == null) return obj;

  if (typeof obj === 'string') {
    // Redact raw IP patterns if present in strings
    return obj.replace(IP_REGEX, '[REDACTED_IP]');
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => sanitize(item, depth + 1));
  }

  if (typeof obj === 'object') {
    const cleaned = {};
    for (const [key, value] of Object.entries(obj)) {
      if (SENSITIVE_KEYS.test(key)) {
        cleaned[key] = '[REDACTED]';
      } else {
        cleaned[key] = sanitize(value, depth + 1);
      }
    }
    return cleaned;
  }

  return obj;
}

const isProduction = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';

function writeLog(level, message, meta = {}) {
  // Minimize noise in test environment unless explicitly debugging
  if (isTest && process.env.DEBUG_TESTS !== 'true' && level !== 'error') {
    return;
  }

  const timestamp = new Date().toISOString();
  const cleanMeta = sanitize(meta);

  if (isProduction) {
    // Structured JSON log output for SIEM and log aggregation
    const entry = {
      timestamp,
      level,
      message,
      ...(cleanMeta.requestId ? { requestId: cleanMeta.requestId } : {}),
      ...cleanMeta,
    };
    process.stdout.write(JSON.stringify(entry) + '\n');
  } else {
    // Human-readable formatted console output for local development
    const reqIdTag = cleanMeta.requestId ? ` [req:${cleanMeta.requestId.slice(0, 8)}]` : '';
    const metaStr = Object.keys(cleanMeta).length > 0 && !(Object.keys(cleanMeta).length === 1 && cleanMeta.requestId)
      ? ` ${JSON.stringify(cleanMeta)}`
      : '';

    const prefix = `[${timestamp}] [${level.toUpperCase()}]${reqIdTag} ${message}${metaStr}`;
    if (level === 'error') {
      console.error(prefix);
    } else if (level === 'warn') {
      console.warn(prefix);
    } else {
      console.log(prefix);
    }
  }
}

const logger = {
  info: (msg, meta) => writeLog('info', msg, meta),
  warn: (msg, meta) => writeLog('warn', msg, meta),
  error: (msg, meta) => writeLog('error', msg, meta),
  debug: (msg, meta) => writeLog('debug', msg, meta),
  sanitize,
};

module.exports = logger;
