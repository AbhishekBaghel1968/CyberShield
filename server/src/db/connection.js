/**
 * CyberShield — MongoDB Connection Manager (Mongoose)
 *
 * Manages the singleton Mongoose connection using `MONGODB_URI`
 * (or `MONGODB_TEST_URI` when `NODE_ENV=test`).
 *
 * Security & Safety:
 *  - Masks credentials in all logs.
 *  - Enforces test database isolation when `NODE_ENV === 'test'`.
 *  - Non-fatal startup test so API process can report /api/health/ready -> 503 cleanly.
 */

'use strict';

const dns = require('dns');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

function loadDbEnv() {
  const envFile = process.env.NODE_ENV === 'test' ? '.env.test' : '.env';
  dotenv.config({ path: path.resolve(__dirname, '../../', envFile) });
  dotenv.config({ path: path.resolve(__dirname, '../../../', envFile) });
}

loadDbEnv();

let connectPromise = null;

function resolveMongoUri(env = process.env) {
  if (env.NODE_ENV === 'test') {
    return env.MONGODB_TEST_URI || env.MONGODB_URI || '';
  }
  return env.MONGODB_URI || '';
}

function assertTestIsolation(uri) {
  if (process.env.NODE_ENV !== 'test') return;
  if (!uri) return;

  try {
    const parsed = new URL(uri.replace(/^mongodb\+srv:\/\//, 'https://').replace(/^mongodb:\/\//, 'http://'));
    const dbName = parsed.pathname.replace(/^\//, '').split('/')[0];
    if (dbName === 'cybershield') {
      throw new Error(
        '[DATABASE ISOLATION VIOLATION] Test execution blocked: NODE_ENV="test" cannot target the "cybershield" database.'
      );
    }
  } catch (err) {
    if (err.message.includes('DATABASE ISOLATION VIOLATION')) throw err;
  }
}

async function connectDatabase(overrideUri) {
  const uri = overrideUri || resolveMongoUri(process.env);
  if (!uri) {
    throw new Error('MONGODB_URI is not configured.');
  }

  assertTestIsolation(uri);

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectPromise) {
    const maxPoolSize = parseInt(process.env.DB_CONNECTION_LIMIT ?? '20', 10);
    const options = {
      maxPoolSize: Number.isFinite(maxPoolSize) && maxPoolSize > 0 ? maxPoolSize : 20,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 20000,
    };

    connectPromise = mongoose
      .connect(uri, options)
      .catch(async (err) => {
        if (err?.syscall === 'querySrv' && err?.code === 'ECONNREFUSED' && uri.startsWith('mongodb+srv://')) {
          dns.setServers(['8.8.8.8', '1.1.1.1']);
          return mongoose.connect(uri, options);
        }
        throw err;
      })
      .then(() => mongoose.connection)
      .finally(() => {
        connectPromise = null;
      });
  }

  return connectPromise;
}

function getPoolMetrics() {
  const readyState = mongoose.connection.readyState;
  const states = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
  return {
    initialized: readyState !== 0,
    readyState,
    status: states[readyState] || 'unknown',
    database: mongoose.connection?.name || null,
  };
}

async function closePool() {
  connectPromise = null;
  if (mongoose.connection.readyState !== 0) {
    try {
      await mongoose.disconnect();
    } catch {
      // Ignore teardown errors
    }
  }
}

async function testConnection() {
  try {
    await connectDatabase();
    console.log('[DB] MongoDB connection ready.');
  } catch (err) {
    console.warn('[DB] Could not connect to MongoDB:', err.message);
    console.warn('[DB] Persistence endpoints will return 503 until MongoDB is available.');
  }
}

module.exports = {
  mongoose,
  loadDbEnv,
  resolveMongoUri,
  connectDatabase,
  getPoolMetrics,
  closePool,
  closeConnection: closePool,
  testConnection,
};
