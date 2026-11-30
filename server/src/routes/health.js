/**
 * CyberShield Phase 3 & 5.9.4 — Health, Liveness & Readiness Endpoints
 *
 *  - GET /api/health       : Combined diagnostic health status (HTTP 200 if process alive)
 *  - GET /api/health/live  : Liveness probe (HTTP 200 if Express event loop is responsive)
 *  - GET /api/health/ready : Readiness probe (HTTP 200 if MySQL responds to ping; HTTP 503 if unavailable)
 *
 * Security: Never exposes credentials, SQL error details, or sensitive host topology.
 */

'use strict';

const { Router } = require('express');
const { getPool, getPoolMetrics } = require('../db/connection');

const router = Router();

/**
 * Probes MySQL connectivity via a pooled connection ping without exposing raw errors.
 * Can be overridden cleanly on router._probeDatabase for isolated readiness unit tests.
 */
async function probeDatabase() {
  let dbStatus = 'unavailable';
  let dbLatencyMs = null;
  let conn = null;

  try {
    const pool = getPool();
    const start = process.hrtime.bigint();
    conn = await pool.getConnection();
    await conn.ping();
    const end = process.hrtime.bigint();
    dbLatencyMs = Number((Number(end - start) / 1e6).toFixed(2));
    dbStatus = 'connected';
  } catch {
    dbStatus = 'unavailable';
  } finally {
    if (conn) {
      conn.release();
    }
  }

  return {
    dbStatus,
    dbLatencyMs,
    poolMetrics: getPoolMetrics(),
  };
}

router._probeDatabase = probeDatabase;

router.get('/live', (_req, res) => {
  res.status(200).json({
    success: true,
    service: 'CyberShield API',
    version: '3.0.0',
    status: 'alive',
    timestamp: new Date().toISOString(),
  });
});

router.get('/ready', async (_req, res) => {
  const { dbStatus, dbLatencyMs, poolMetrics } = await router._probeDatabase();
  const isReady = dbStatus === 'connected';

  return res.status(isReady ? 200 : 503).json({
    success: isReady,
    service: 'CyberShield API',
    version: '3.0.0',
    status: isReady ? 'ready' : 'not_ready',
    database: dbStatus,
    dbLatencyMs,
    pool: poolMetrics,
    timestamp: new Date().toISOString(),
  });
});

router.get('/', async (_req, res) => {
  const { dbStatus, dbLatencyMs, poolMetrics } = await router._probeDatabase();

  res.status(200).json({
    success: true,
    service: 'CyberShield API',
    version: '3.0.0',
    phase: 'Phase 3 — Backend & MySQL Foundation',
    status: 'ok',
    ready: dbStatus === 'connected',
    database: dbStatus,
    dbLatencyMs,
    pool: poolMetrics,
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
