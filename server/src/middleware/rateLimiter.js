/**
 * CyberShield Phase 4 & 5.6 — Auth & API Rate Limiters
 *
 * apiLimiter:       300 requests per 15 min — applied globally to /api/
 * scanLimiter:      30 requests per 1 min   — applied to POST /api/scans
 * authLimiter:      10 requests per 15 min  — applied to POST /api/auth/login
 * registerLimiter:  5 requests per 15 min   — applied to POST /api/auth/register
 * bootstrapLimiter: 5 requests per 15 min   — applied to POST /api/auth/admin-bootstrap
 *
 * Using express-rate-limit with in-memory store. Replace store with Redis for multi-instance clusters.
 */

'use strict';

const rateLimit = require('express-rate-limit');
const { MemoryStore } = rateLimit;

const apiStore = new MemoryStore();
const scanStore = new MemoryStore();
const authStore = new MemoryStore();
const registerStore = new MemoryStore();
const bootstrapStore = new MemoryStore();

const isTest = () => process.env.NODE_ENV === 'test';

// Global API limiter (300 requests per 15 minutes per IP)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many requests to the CyberShield API. Please try again later.',
  },
  skip: (req) => isTest() && req.headers['x-test-rate-limit'] !== 'api',
  store: apiStore,
});

// Dedicated scan limiter (30 scans per minute per IP)
const scanLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Scan rate limit exceeded. Please wait a moment before running another scan.',
  },
  skip: (req) => isTest() && req.headers['x-test-rate-limit'] !== 'scan',
  store: scanStore,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many login attempts. Please try again in 15 minutes.',
  },
  skipSuccessfulRequests: false,
  store: authStore,
});

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many registration attempts. Please try again in 15 minutes.',
  },
  store: registerStore,
});

const bootstrapLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many admin bootstrap attempts. rate limit exceeded, please try again in 15 minutes.',
  },
  store: bootstrapStore,
});

/**
 * Resets rate limiter memory stores for test isolation.
 */
async function resetLimiters() {
  await Promise.all([
    apiStore.resetAll(),
    scanStore.resetAll(),
    authStore.resetAll(),
    registerStore.resetAll(),
    bootstrapStore.resetAll(),
  ]);
}

module.exports = {
  apiLimiter,
  scanLimiter,
  authLimiter,
  registerLimiter,
  bootstrapLimiter,
  resetLimiters,
};
