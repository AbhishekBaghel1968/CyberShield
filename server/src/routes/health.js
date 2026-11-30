/**
 * CyberShield — Health, Liveness & Readiness Endpoints (MongoDB)
 *
 *  - GET /api/health       : Combined diagnostic health status
 *  - GET /api/health/live  : Liveness probe
 *  - GET /api/health/ready : Readiness probe (HTTP 200 if MongoDB responds to ping; HTTP 503 if unavailable)
 */

'use strict';

const { Router } = require('express');
const { mongoose, getPoolMetrics } = require('../db/connection');

const router = Router();

async function probeDatabase() {
  let dbStatus = 'unavailable';
  let dbLatencyMs = null;

  try {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      const start = process.hrtime.bigint();
      await mongoose.connection.db.admin().ping();
      const end = process.hrtime.bigint();
      dbLatencyMs = Number((Number(end - start) / 1e6).toFixed(2));
      dbStatus = 'connected';
    }
  } catch {
    dbStatus = 'unavailable';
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
    databaseEngine: 'MongoDB',
    status: 'ok',
    ready: dbStatus === 'connected',
    database: dbStatus,
    dbLatencyMs,
    pool: poolMetrics,
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
