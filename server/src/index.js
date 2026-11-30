/**
 * CyberShield Phase 4 — Express Application
 *
 * Exports the configured Express `app` for both production startup
 * and test imports. The HTTP server is started only when this file
 * is executed directly (not when required by tests).
 *
 * Phase 4 additions:
 *  - cookie-parser middleware (reads HttpOnly JWT cookie)
 *  - CORS updated with credentials: true
 *  - Auth routes: POST /api/auth/register, /login, /logout, GET /api/auth/me
 */

'use strict';

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { json } = require('express');

const { connectDatabase, testConnection } = require('./db/connection');
const { validateEnv, assertEnv } = require('./config/validateEnv');
const healthRouter = require('./routes/health');
const scansRouter = require('./routes/scans');
const authRouter = require('./routes/auth');
const adminRouter = require('./routes/admin');
const incidentsRouter = require('./routes/incidents');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { apiLimiter } = require('./middleware/rateLimiter');
const requestLogger = require('./middleware/requestLogger');

const app = express();
const PORT = parseInt(process.env.PORT ?? '5000', 10);
const CLIENT_ORIGIN =
  process.env.CLIENT_ORIGIN ?? (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173');

// ── Reverse Proxy Configuration (Phase 5.6) ────────────────────────────────
const TRUST_PROXY = process.env.TRUST_PROXY ?? (process.env.NODE_ENV === 'production' ? '1' : 'loopback');
app.set(
  'trust proxy',
  TRUST_PROXY === 'false' ? false : !isNaN(Number(TRUST_PROXY)) ? Number(TRUST_PROXY) : TRUST_PROXY
);

// ── Security Headers via Helmet (Phase 5.6 & 5.9.4) ────────────────────────
function buildCspDirectives(env = process.env) {
  const isProduction = env.NODE_ENV === 'production';

  return {
    defaultSrc: ["'self'"],
    // Vite production dist/index.html contains zero inline scripts; drop 'unsafe-inline' in production
    scriptSrc: isProduction ? ["'self'"] : ["'self'", "'unsafe-inline'"],
    styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com'],
    imgSrc: [
      "'self'",
      'data:',
      'blob:',
      'https://*.tile.openstreetmap.org',
      'https://server.arcgisonline.com',
      'https://services.arcgisonline.com',
      'https://api.mapbox.com',
    ],
    connectSrc: [
      "'self'",
      'https://*.tile.openstreetmap.org',
      'https://server.arcgisonline.com',
      'https://services.arcgisonline.com',
      'https://api.mapbox.com',
      ...(isProduction ? [] : ['http://localhost:*', 'ws://localhost:*']),
    ],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'self'"],
  };
}

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: buildCspDirectives(),
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts:
      process.env.NODE_ENV === 'production'
        ? {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: true,
          }
        : false,
  })
);

// ── CORS Configuration (Phase 5.6) ─────────────────────────────────────────
const allowedOrigins = Array.from(
  new Set([
    ...CLIENT_ORIGIN.split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
    ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
      : []),
  ])
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (curl, mobile, health monitors)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked: Origin ${origin} is not allowed.`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Test-Rate-Limit', 'X-Request-Id'],
    credentials: true, // Required for HttpOnly cookie auth
    maxAge: 86400, // 24 hours preflight caching
  })
);

// ── Structured Request Logger with Correlation IDs (Phase 5.7) ──────────────
app.use(requestLogger);

// ── Request Body Limits & Rate Limiting ─────────────────────────────────────
// Limit request body to 50 KB to prevent payload amplification attacks
app.use(json({ limit: '50kb' }));

// Parse cookies — must come before routes that read req.cookies
app.use(cookieParser());

// Global API rate limiting (Phase 5.6)
app.use('/api', apiLimiter);

// Ensure MongoDB connection on serverless cold starts (Vercel Express service)
app.use('/api', async (req, res, next) => {
  if (process.env.NODE_ENV !== 'test') {
    try {
      await connectDatabase();
    } catch (err) {
      // Non-fatal: /api/health/live returns 200; DB-dependent routes return 503 cleanly
    }
  }
  next();
});

// ── Routes ──────────────────────────────────────────────────────────────────

app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/scans', scansRouter);
app.use('/api/incidents', incidentsRouter);
app.use('/api/admin', adminRouter);

// ── Error handlers (must be last) ──────────────────────────────────────────

app.use(notFoundHandler);
app.use(errorHandler);

// Attach validators & CSP builder for testability
app.validateEnv = validateEnv;
app.buildCspDirectives = buildCspDirectives;

// ── Export app (always) ────────────────────────────────────────────────────
// Tests require the app directly without starting the listener.

module.exports = app;

// ── Startup (only when run directly) ───────────────────────────────────────

if (require.main === module) {
  async function start() {
    assertEnv();

    await testConnection();

    app.listen(PORT, () => {
      console.log(`[CyberShield] Backend running on http://localhost:${PORT}`);
      console.log(`[CyberShield] CORS allowed origin: ${CLIENT_ORIGIN}`);
      console.log(`[CyberShield] NODE_ENV: ${process.env.NODE_ENV ?? 'development'}`);
    });
  }

  start().catch((err) => {
    console.error(err.message ?? err);
    process.exit(1);
  });
}
