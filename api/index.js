/**
 * CyberShield — Vercel Serverless API Entrypoint
 *
 * Bridges Vercel's `/api/*` Serverless Function runtime to the Express `app`
 * and ensures MongoDB is connected on cold starts before handling requests.
 */

'use strict';

const app = require('../server/src/index');
const { connectDatabase } = require('../server/src/db/connection');

module.exports = async function handler(req, res) {
  try {
    await connectDatabase();
  } catch (err) {
    // Allow /api/health/live (200) and /api/health/ready (503) to respond cleanly
    console.error('[CyberShield Vercel] MongoDB connection error:', err.message);
  }

  return app(req, res);
};
