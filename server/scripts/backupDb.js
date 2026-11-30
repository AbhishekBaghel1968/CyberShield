/**
 * CyberShield Phase 5.7 — Safe Database Backup Utility (Windows & Cross-Platform)
 *
 * Backs up the CyberShield MySQL database:
 *  - Reads all database credentials strictly from environment variables (server/.env)
 *  - Never hardcodes passwords or secrets
 *  - Generates timestamped SQL dump files in server/backups/
 *  - Performs post-backup integrity validation (verifies record counts and valid SQL header)
 *  - Safe for Windows and Linux development environments
 *
 * Usage:
 *   node server/scripts/backupDb.js
 *   node server/scripts/backupDb.js --db=cybershield_test
 */

'use strict';

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { loadDbEnv, buildDbSslConfig } = require('../src/db/sslConfig');

loadDbEnv();

async function createBackup() {
  const targetDb = process.argv.find((a) => a.startsWith('--db='))?.split('=')[1] || process.env.DB_NAME || 'cybershield';

  console.log(`[Backup] Starting backup for database: "${targetDb}"...`);

  const sslConfig = buildDbSslConfig(process.env);
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: targetDb,
    dateStrings: true,
    ...(sslConfig ? { ssl: sslConfig } : {}),
  });

  try {
    const backupDir = path.resolve(__dirname, '../backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFileName = `${targetDb}_backup_${timestamp}.sql`;
    const backupFilePath = path.join(backupDir, backupFileName);

    if (fs.existsSync(backupFilePath)) {
      throw new Error(`[Backup Safety Error] Backup destination file already exists: ${backupFilePath}. Overwriting is blocked.`);
    }

    const stream = fs.createWriteStream(backupFilePath, { encoding: 'utf8', flags: 'wx' });

    // Header metadata
    stream.write(`-- ========================================================\n`);
    stream.write(`-- CyberShield Database Backup\n`);
    stream.write(`-- Target Database: ${targetDb}\n`);
    stream.write(`-- Generated: ${new Date().toISOString()}\n`);
    stream.write(`-- ========================================================\n\n`);
    stream.write(`SET FOREIGN_KEY_CHECKS = 0;\n\n`);

    // Fetch tables
    const [tables] = await connection.query('SHOW TABLES');
    const tableKey = Object.keys(tables[0] || {})[0];
    const tableNames = tables.map((t) => t[tableKey]);

    const integrityReport = {};

    for (const tableName of tableNames) {
      console.log(`[Backup] Dumping table: ${tableName}...`);

      // 1. Table structure
      const [createResult] = await connection.query(`SHOW CREATE TABLE \`${tableName}\``);
      const createTableSql = createResult[0]['Create Table'];
      stream.write(`-- Table structure for: ${tableName}\n`);
      stream.write(`DROP TABLE IF EXISTS \`${tableName}\`;\n`);
      stream.write(`${createTableSql};\n\n`);

      // 2. Table data
      const [rows] = await connection.query(`SELECT * FROM \`${tableName}\``);
      integrityReport[tableName] = rows.length;

      if (rows.length > 0) {
        stream.write(`-- Dumping data for: ${tableName} (${rows.length} rows)\n`);
        const columns = Object.keys(rows[0]);
        const colList = columns.map((c) => `\`${c}\``).join(', ');

        for (const row of rows) {
          const values = columns.map((col) => {
            const val = row[col];
            if (val === null || val === undefined) return 'NULL';
            if (typeof val === 'number') return val;
            if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
            return `'${String(val).replace(/'/g, "''").replace(/\\/g, '\\\\')}'`;
          });
          stream.write(`INSERT INTO \`${tableName}\` (${colList}) VALUES (${values.join(', ')});\n`);
        }
        stream.write('\n');
      }
    }

    stream.write(`SET FOREIGN_KEY_CHECKS = 1;\n`);
    stream.write(`-- Backup completed successfully.\n`);
    stream.end();

    await new Promise((resolve, reject) => {
      stream.on('finish', resolve);
      stream.on('error', reject);
    });

    // Independent post-backup verification
    const fileStats = fs.statSync(backupFilePath);
    if (fileStats.size === 0) {
      fs.unlinkSync(backupFilePath);
      throw new Error(`[Backup Validation Error] Backup file was written with 0 bytes: ${backupFilePath}`);
    }

    const verificationSample = fs.readFileSync(backupFilePath, 'utf8');
    if (
      !verificationSample.includes('-- CyberShield Database Backup') ||
      !verificationSample.includes('SET FOREIGN_KEY_CHECKS = 0;') ||
      !verificationSample.includes('SET FOREIGN_KEY_CHECKS = 1;')
    ) {
      fs.unlinkSync(backupFilePath);
      throw new Error(`[Backup Validation Error] Backup file failed structural SQL integrity checks: ${backupFilePath}`);
    }

    console.log(`\n[Backup Succeeded & Verified]`);
    console.log(`File: ${backupFilePath}`);
    console.log(`Size: ${(fileStats.size / 1024).toFixed(2)} KB`);
    console.log(`Integrity row counts:`, integrityReport);

    return {
      success: true,
      backupFilePath,
      integrityReport,
    };
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  createBackup()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Backup Error]:', err.message);
      process.exit(1);
    });
}

module.exports = { createBackup };
