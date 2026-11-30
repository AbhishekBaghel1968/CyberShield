/**
 * CyberShield Phase 3 — MySQL Connection Pool
 *
 * Uses mysql2 promise-based pool for safe, non-blocking queries.
 * All SQL uses parameterised placeholders — never string interpolation.
 */

'use strict';

const mysql = require('mysql2/promise');
const { loadDbEnv, buildDbSslConfig } = require('./sslConfig');

// Load environment variables consistently (.env.test in test, server/.env / root .env otherwise)
loadDbEnv();

/** Lazily created singleton pool */
let pool = null;

/**
 * Returns the shared connection pool, creating it on first call.
 * Enforces database isolation: aborts if NODE_ENV=test and DB_NAME=cybershield.
 * @returns {mysql.Pool}
 */
function getPool() {
  if (!pool) {
    const isTest = process.env.NODE_ENV === 'test';
    const configuredDb = process.env.DB_NAME;

    // Strict safety rule: Prevent tests from ever touching development database
    if (isTest && configuredDb === 'cybershield') {
      throw new Error(
        `[DATABASE ISOLATION VIOLATION] Test execution blocked: NODE_ENV is "test" but DB_NAME is "${configuredDb}". ` +
        `Tests must strictly use the isolated test database "cybershield_test" to prevent development data pollution.`
      );
    }

    const dbName = isTest ? 'cybershield_test' : (configuredDb ?? 'cybershield');
    const connectionLimit = parseInt(process.env.DB_CONNECTION_LIMIT ?? '15', 10);
    const queueLimit = parseInt(process.env.DB_QUEUE_LIMIT ?? '100', 10);

    // Optional Cloud Database TLS/SSL configuration (shared with backup/restore utilities)
    const sslConfig = buildDbSslConfig(process.env);

    pool = mysql.createPool({
      host: process.env.DB_HOST ?? 'localhost',
      port: parseInt(process.env.DB_PORT ?? '3306', 10),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: dbName,
      waitForConnections: true,
      connectionLimit,
      queueLimit,
      connectTimeout: 10000, // 10s timeout on initial connection
      enableKeepAlive: true,  // Prevent idle connection drops from MySQL 8.4
      keepAliveInitialDelay: 10000,
      // Return dates as strings to avoid timezone confusion
      dateStrings: true,
      ...(sslConfig ? { ssl: sslConfig } : {}),
    });
  }
  return pool;
}

/**
 * Retrieves connection pool operational health metrics.
 */
function getPoolMetrics() {
  if (!pool) {
    return { initialized: false, activeConnections: 0, freeConnections: 0, queued: 0 };
  }
  return {
    initialized: true,
    totalConnections: pool.pool?._allConnections?.length ?? 0,
    freeConnections: pool.pool?._freeConnections?.length ?? 0,
    queuedRequests: pool.pool?._connectionQueue?.length ?? 0,
  };
}

/**
 * Closes the active connection pool and resets the singleton reference.
 */
async function closePool() {
  if (pool) {
    const currentPool = pool;
    pool = null;
    try {
      await currentPool.end();
    } catch {
      // Ignore teardown errors
    }
  }
}

/**
 * Executes a parameterised query and returns [rows, fields].
 * @param {string} sql
 * @param {Array} params
 */
async function query(sql, params = []) {
  const db = getPool();
  return db.execute(sql, params);
}

/**
 * Tests the database connection at startup.
 * Logs success or failure; does NOT throw — server continues either way.
 */
async function testConnection() {
  let conn = null;
  try {
    const db = getPool();
    conn = await db.getConnection();
    await conn.ping();
    console.log('[DB] MySQL connection pool ready.');
  } catch (err) {
    console.warn('[DB] Could not connect to MySQL:', err.message);
    console.warn('[DB] Scan persistence endpoints will return 503 until a database is available.');
  } finally {
    if (conn) {
      conn.release();
    }
  }
}

module.exports = { getPool, query, testConnection, closePool, getPoolMetrics };
