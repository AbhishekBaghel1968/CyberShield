/**
 * CyberShield Phase 5.4.2 — Test Database Isolation Helper
 *
 * Enforces strict isolation:
 * - Guarantees that tests only connect to `cybershield_test`.
 * - Prevents tests from running against the development database `cybershield`.
 * - Provides safe initialization and seeding for test suites.
 */

'use strict';

const path = require('path');
const dotenv = require('dotenv');

// Load .env.test with override
dotenv.config({
  path: path.resolve(__dirname, '../../.env.test'),
  override: true,
});

process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'cybershield_test';

const { getPool, query: dbQuery } = require('../db/connection');
const { applyPerformanceIndexes } = require('../db/migrate');

/**
 * Validates that the active database is strictly `cybershield_test`.
 * Throws a fatal security error if any test attempts to connect to `cybershield`.
 */
function assertDatabaseIsolated() {
  if (process.env.DB_NAME === 'cybershield') {
    throw new Error(
      '[CRITICAL SECURITY BLOCKER] Test execution aborted: process.env.DB_NAME is set to "cybershield". ' +
      'Automated integration tests must NEVER run against the development database! ' +
      'Configure DB_NAME="cybershield_test" in server/.env.test.'
    );
  }
}

/**
 * Prepares the test database `cybershield_test`:
 *  - Verifies isolation
 *  - Ensures tables `users` and `scans` exist
 *  - Seeds at least 1 anonymous scan (user_id = NULL) to satisfy LEFT JOIN checks
 */
async function ensureTestDatabaseReady() {
  assertDatabaseIsolated();

  const pool = getPool();
  const conn = await pool.getConnection();
  try {
    const [dbResult] = await conn.query('SELECT DATABASE() AS current_db');
    const currentDb = dbResult[0]?.current_db;

    if (currentDb === 'cybershield') {
      throw new Error(
        `[CRITICAL SECURITY BLOCKER] Connected to database "${currentDb}"! Aborting test setup immediately.`
      );
    }

    if (currentDb !== 'cybershield_test') {
      throw new Error(
        `[DATABASE ISOLATION MISMATCH] Expected database "cybershield_test" but connected to "${currentDb}".`
      );
    }

    // Ensure scan_locations table exists
    await conn.query(`
      CREATE TABLE IF NOT EXISTS scan_locations (
        id              INT UNSIGNED      NOT NULL AUTO_INCREMENT,
        scan_id         INT UNSIGNED      NOT NULL,
        user_id         INT UNSIGNED      NULL,
        latitude        DECIMAL(10, 7)    NULL,
        longitude       DECIMAL(10, 7)    NULL,
        accuracy_meters FLOAT             NULL,
        location_source ENUM('GPS','GEO_IP') NOT NULL,
        city            VARCHAR(100)      NULL,
        state           VARCHAR(100)      NULL,
        region          VARCHAR(100)      NULL,
        country         VARCHAR(100)      NULL,
        country_code    VARCHAR(10)       NULL,
        captured_at     DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at      DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_scan_locations_scan_id (scan_id),
        KEY idx_scan_locations_user_id (user_id),
        KEY idx_scan_locations_source (location_source),
        KEY idx_scan_locations_captured_at (captured_at),
        CONSTRAINT fk_scan_locations_scan
          FOREIGN KEY (scan_id) REFERENCES scans (id)
          ON DELETE CASCADE
          ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Ensure fraud_incidents table exists
    await conn.query(`
      CREATE TABLE IF NOT EXISTS fraud_incidents (
        id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
        user_id             INT UNSIGNED NOT NULL,
        scan_id             INT UNSIGNED NULL,
        incident_city       VARCHAR(100) NULL,
        incident_state      VARCHAR(100) NULL,
        incident_country    VARCHAR(100) NULL DEFAULT 'India',
        approx_latitude     DECIMAL(10, 7) NULL,
        approx_longitude    DECIMAL(10, 7) NULL,
        incident_date       DATE         NOT NULL,
        fraud_category      VARCHAR(80)  NOT NULL,
        transaction_ref     VARCHAR(120) NULL,
        description         VARCHAR(1500) NOT NULL,
        verification_status ENUM('USER_REPORTED_UNVERIFIED','REVIEWED') NOT NULL DEFAULT 'USER_REPORTED_UNVERIFIED',
        created_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_fraud_incidents_user_created (user_id, created_at DESC),
        KEY idx_fraud_incidents_scan_id (scan_id),
        KEY idx_fraud_incidents_date (incident_date),
        KEY idx_fraud_incidents_category (fraud_category),
        KEY idx_fraud_incidents_location (incident_state, incident_city),
        CONSTRAINT fk_fraud_incidents_user
          FOREIGN KEY (user_id) REFERENCES users (id)
          ON DELETE CASCADE
          ON UPDATE CASCADE,
        CONSTRAINT fk_fraud_incidents_scan
          FOREIGN KEY (scan_id) REFERENCES scans (id)
          ON DELETE SET NULL
          ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Ensure baseline anonymous scan exists for NULL user_id tests
    const [anonRows] = await conn.query(
      'SELECT id FROM scans WHERE user_id IS NULL LIMIT 1'
    );
    if (anonRows.length === 0) {
      await conn.query(`
        INSERT INTO scans (user_id, scan_type, input_summary, risk_score, risk_category, indicators_json, created_at)
        VALUES (NULL, 'url', 'https://anonymous-seed.local', 15, 'Low Risk Indicators', '[]', NOW())
      `);
    }

    // Ensure performance indexes exist on test database
    await applyPerformanceIndexes();
  } finally {
    conn.release();
  }
}

module.exports = {
  assertDatabaseIsolated,
  ensureTestDatabaseReady,
};

