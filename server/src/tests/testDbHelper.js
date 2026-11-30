/**
 * CyberShield — MongoDB Test Database Isolation Helper
 *
 * Enforces strict isolation:
 * - Guarantees that tests never connect to the development/production `cybershield` database.
 * - Uses an isolated in-memory MongoDB instance (mongodb-memory-server) by default,
 *   or MONGODB_TEST_URI when explicitly provided (still blocking `/cybershield`).
 * - Provides safe initialization, index sync, seeding, and clean teardown.
 */

'use strict';

const path = require('path');
const dotenv = require('dotenv');
const { MongoMemoryServer } = require('mongodb-memory-server');

dotenv.config({
  path: path.resolve(__dirname, '../../.env.test'),
  override: true,
});

process.env.NODE_ENV = 'test';

const { mongoose, connectDatabase, closeConnection } = require('../db/connection');
const Scan = require('../models/Scan');

let memoryServer = null;

/**
 * Validates that test execution cannot target the `cybershield` dev/prod database.
 */
function assertDatabaseIsolated() {
  const candidate = process.env.MONGODB_TEST_URI || '';
  if (candidate) {
    const dbNameMatch = candidate.match(/\/([^/?]+)(?:\?|$)/);
    const dbName = dbNameMatch ? dbNameMatch[1].toLowerCase() : '';
    if (dbName === 'cybershield') {
      throw new Error(
        '[CRITICAL SECURITY BLOCKER] Test execution aborted: MongoDB URI points to "cybershield". ' +
          'Automated integration tests must NEVER run against the development or production database!'
      );
    }
  }
}

/**
 * Starts (or reuses) an isolated MongoDB test database, connects Mongoose,
 * syncs model indexes, and seeds at least 1 anonymous scan (userId = null).
 */
async function ensureTestDatabaseReady() {
  if (!process.env.MONGODB_TEST_URI) {
    delete process.env.MONGODB_URI;
  }
  assertDatabaseIsolated();

  if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
    const activeName = mongoose.connection.db.databaseName;
    if (activeName && activeName.toLowerCase() === 'cybershield') {
      throw new Error(
        `[CRITICAL SECURITY BLOCKER] Connected to database "${activeName}"! Aborting test setup immediately.`
      );
    }
    return mongoose.connection;
  }

  let uri = process.env.MONGODB_TEST_URI;
  if (!uri) {
    if (!memoryServer) {
      memoryServer = await MongoMemoryServer.create({
        instance: { dbName: 'cybershield_test' },
      });
    }
    uri = memoryServer.getUri('cybershield_test');
  }

  process.env.MONGODB_TEST_URI = uri;
  process.env.MONGODB_URI = uri;

  await connectDatabase(uri);

  const activeName = mongoose.connection.db?.databaseName || '';
  if (activeName.toLowerCase() === 'cybershield') {
    throw new Error(
      `[CRITICAL SECURITY BLOCKER] Connected to database "${activeName}"! Aborting test setup immediately.`
    );
  }

  const anonCount = await Scan.countDocuments({ userId: null });
  if (anonCount === 0) {
    await Scan.create({
      userId: null,
      scanType: 'url',
      inputSummary: 'https://test-seed.example.com',
      riskScore: 10,
      riskCategory: 'Low',
      indicators: [],
    });
  }

  return mongoose.connection;
}

/**
 * Cleanly closes Mongoose and stops the in-memory MongoDB instance if started.
 */
async function closeTestDatabase() {
  await closeConnection();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = {
  assertDatabaseIsolated,
  ensureTestDatabaseReady,
  closeTestDatabase,
};
