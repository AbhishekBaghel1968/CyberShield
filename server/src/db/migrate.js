/**
 * CyberShield Phase 5.7 & 5.9.4 — Idempotent Database Migration Runner
 *
 * Supports Database Privilege Separation:
 *  - CLI execution (`npm run migrate --prefix server`) uses `MIGRATION_DB_USER` and
 *    `MIGRATION_DB_PASSWORD` when configured, falling back to `DB_USER`/`DB_PASSWORD` in dev/test.
 *  - Runtime startup (`startupMode: true`) uses the runtime pool and checks existing indexes
 *    without requiring ALTER/INDEX grants on the runtime account when indexes already exist.
 *  - Uses a session-scoped MySQL advisory lock (GET_LOCK/RELEASE_LOCK) to avoid concurrent DDL races.
 */

'use strict';

const mysql = require('mysql2/promise');
const { getPool } = require('./connection');
const { loadDbEnv, buildDbSslConfig } = require('./sslConfig');

const MIGRATION_LOCK_NAME = 'cybershield_perf_index_migration';
const MIGRATION_LOCK_TIMEOUT_SEC = 15;

/**
 * Applies performance optimization indexes if not already present.
 * @param {{ startupMode?: boolean, useMigrationAccount?: boolean }} [options]
 */
async function applyPerformanceIndexes(options = {}) {
  const { startupMode = false, useMigrationAccount = false } = options;
  let conn = null;
  let dedicatedConn = false;
  let lockAcquired = false;

  try {
    loadDbEnv();

    if (useMigrationAccount && process.env.MIGRATION_DB_USER) {
      const sslConfig = buildDbSslConfig(process.env);
      const dbName =
        process.env.NODE_ENV === 'test' ? 'cybershield_test' : (process.env.DB_NAME ?? 'cybershield');
      conn = await mysql.createConnection({
        host: process.env.DB_HOST ?? 'localhost',
        port: parseInt(process.env.DB_PORT ?? '3306', 10),
        user: process.env.MIGRATION_DB_USER,
        password: process.env.MIGRATION_DB_PASSWORD ?? process.env.DB_PASSWORD,
        database: dbName,
        ...(sslConfig ? { ssl: sslConfig } : {}),
      });
      dedicatedConn = true;
    } else {
      const pool = getPool();
      conn = await pool.getConnection();
    }

    const [lockRows] = await conn.query('SELECT GET_LOCK(?, ?) AS acquired', [
      MIGRATION_LOCK_NAME,
      MIGRATION_LOCK_TIMEOUT_SEC,
    ]);
    lockAcquired = Number(lockRows?.[0]?.acquired) === 1;

    if (!lockAcquired) {
      console.warn('[DB Migration] Could not acquire migration lock within timeout; skipping concurrent index check.');
      return;
    }

    // Ensure additive schema upgrades (fraud_incidents table + scan_locations user_id/state)
    const [existingTables] = await conn.query(`
      SELECT TABLE_NAME
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
    `);
    const tableSet = new Set(existingTables.map((t) => String(t.TABLE_NAME).toLowerCase()));

    if (!tableSet.has('fraud_incidents')) {
      try {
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
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
        console.log('[DB Migration] Created table "fraud_incidents".');
      } catch (ddlErr) {
        if (
          startupMode &&
          ['ER_TABLEACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR', 'ER_SPECIFIC_ACCESS_DENIED_ERROR'].includes(
            ddlErr.code
          )
        ) {
          console.warn('[DB Migration] Runtime user lacks CREATE privilege for "fraud_incidents".');
        } else {
          throw ddlErr;
        }
      }
    }

    if (tableSet.has('scan_locations')) {
      const [existingCols] = await conn.query(`
        SELECT COLUMN_NAME
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'scan_locations'
      `);
      const colSet = new Set(existingCols.map((c) => String(c.COLUMN_NAME).toLowerCase()));

      const additiveColumns = [
        {
          name: 'user_id',
          sql: 'ALTER TABLE scan_locations ADD COLUMN user_id INT UNSIGNED NULL AFTER scan_id',
        },
        {
          name: 'state',
          sql: 'ALTER TABLE scan_locations ADD COLUMN state VARCHAR(100) NULL AFTER city',
        },
      ];

      for (const col of additiveColumns) {
        if (!colSet.has(col.name)) {
          try {
            await conn.query(col.sql);
            console.log(`[DB Migration] Added column "${col.name}" on table "scan_locations".`);
          } catch (ddlErr) {
            if (
              startupMode &&
              ['ER_TABLEACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR', 'ER_SPECIFIC_ACCESS_DENIED_ERROR'].includes(
                ddlErr.code
              )
            ) {
              console.warn(`[DB Migration] Runtime user lacks ALTER privilege for column "${col.name}".`);
            } else {
              throw ddlErr;
            }
          }
        }
      }
    }

    const [existing] = await conn.query(`
      SELECT TABLE_NAME, INDEX_NAME
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
    `);

    const existingSet = new Set(
      existing.map((row) => `${row.TABLE_NAME}.${row.INDEX_NAME}`.toLowerCase())
    );

    const targetIndexes = [
      {
        table: 'scans',
        name: 'idx_scans_user_created',
        sql: 'ALTER TABLE scans ADD INDEX idx_scans_user_created (user_id, created_at DESC)',
      },
      {
        table: 'scans',
        name: 'idx_scans_risk_created',
        sql: 'ALTER TABLE scans ADD INDEX idx_scans_risk_created (risk_score, created_at DESC)',
      },
      {
        table: 'users',
        name: 'idx_users_role_created',
        sql: 'ALTER TABLE users ADD INDEX idx_users_role_created (role, created_at DESC)',
      },
      {
        table: 'users',
        name: 'idx_users_created_at',
        sql: 'ALTER TABLE users ADD INDEX idx_users_created_at (created_at DESC)',
      },
      {
        table: 'scan_locations',
        name: 'idx_scan_loc_source_captured',
        sql: 'ALTER TABLE scan_locations ADD INDEX idx_scan_loc_source_captured (location_source, captured_at DESC)',
      },
      {
        table: 'scan_locations',
        name: 'idx_scan_locations_user_id',
        sql: 'ALTER TABLE scan_locations ADD INDEX idx_scan_locations_user_id (user_id)',
      },
    ];

    let appliedCount = 0;
    for (const item of targetIndexes) {
      const key = `${item.table}.${item.name}`.toLowerCase();
      if (!existingSet.has(key)) {
        try {
          await conn.query(item.sql);
          console.log(`[DB Migration] Applied index "${item.name}" on table "${item.table}".`);
          appliedCount++;
        } catch (ddlErr) {
          if (
            startupMode &&
            ['ER_TABLEACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR', 'ER_SPECIFIC_ACCESS_DENIED_ERROR'].includes(
              ddlErr.code
            )
          ) {
            console.warn(
              `[DB Migration] Runtime user lacks ALTER/INDEX privileges to create "${item.name}". Run "npm run migrate --prefix server" with MIGRATION_DB_USER.`
            );
          } else {
            throw ddlErr;
          }
        }
      }
    }

    if (appliedCount === 0) {
      console.log('[DB Migration] All performance indexes are already up-to-date.');
    }
  } catch (err) {
    console.error('[DB Migration] Error verifying/applying indexes:', err.message);
  } finally {
    if (conn) {
      if (lockAcquired) {
        try {
          await conn.query('SELECT RELEASE_LOCK(?)', [MIGRATION_LOCK_NAME]);
        } catch {
          // Ignore lock release failures during teardown
        }
      }
      if (dedicatedConn) {
        await conn.end().catch(() => {});
      } else {
        conn.release();
      }
    }
  }
}

if (require.main === module) {
  applyPerformanceIndexes({ startupMode: false, useMigrationAccount: true })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { applyPerformanceIndexes };
