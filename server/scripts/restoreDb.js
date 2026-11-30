/**
 * CyberShield Phase 5.7 — Safe Database Restore Utility
 *
 * Restores a CyberShield database from a verified SQL backup file:
 *  - Strict safety checks: requires explicit --confirm flag to prevent accidental execution
 *  - Never automatically overwrites an existing database without explicit intent
 *  - Reads credentials strictly from server/.env
 *  - Verifies backup file existence and format before execution
 *
 * Usage:
 *   node server/scripts/restoreDb.js --file=path/to/backup.sql --confirm
 */

'use strict';

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { loadDbEnv, buildDbSslConfig } = require('../src/db/sslConfig');

loadDbEnv();

async function restoreBackup() {
  const fileArg = process.argv.find((a) => a.startsWith('--file='))?.split('=')[1];
  const confirmArg = process.argv.includes('--confirm');
  const targetDbArg = process.argv.find((a) => a.startsWith('--db='))?.split('=')[1];
  const forceTargetArg = process.argv.find((a) => a.startsWith('--force-target-database='))?.split('=')[1];
  const overrideDbArg = process.argv.includes('--override-target-db');

  if (!fileArg) {
    console.error('[Restore Error] Missing backup file path. Specify with --file=path/to/backup.sql');
    process.exit(1);
  }

  if (!targetDbArg) {
    console.error('[Restore Error] Explicit target database must be provided via --db=<database_name>.');
    console.error('Implicit default databases are disallowed for destructive restoration safety.');
    process.exit(1);
  }

  const targetDb = targetDbArg.trim();

  // Multi-layer Protection for Production and Development Databases
  const isProtectedDb = targetDb === 'cybershield' || targetDb === 'cybershield_production' || process.env.NODE_ENV === 'production';
  if (isProtectedDb) {
    const isEnvAllowed = process.env.ALLOW_DESTRUCTIVE_RESTORE === 'true';
    const isForceMatching = forceTargetArg === targetDb;

    if (!isEnvAllowed || !isForceMatching) {
      console.error(`\n[CRITICAL RESTORE SAFETY BLOCKER]`);
      console.error(`Target database "${targetDb}" is a protected development or production database.`);
      console.error(`Accidental overwrite protection is active. Restoring into "${targetDb}" requires all of the following:`);
      console.error(`  1. Environment variable ALLOW_DESTRUCTIVE_RESTORE=true`);
      console.error(`  2. CLI argument --force-target-database=${targetDb}`);
      console.error(`  3. CLI argument --confirm\n`);
      process.exit(1);
    }
  }

  const backupFilePath = path.resolve(process.cwd(), fileArg);
  if (!fs.existsSync(backupFilePath)) {
    console.error(`[Restore Error] File does not exist at: ${backupFilePath}`);
    process.exit(1);
  }

  const fileStats = fs.statSync(backupFilePath);
  if (fileStats.size === 0) {
    console.error(`[Restore Error] Backup file is empty (0 bytes): ${backupFilePath}`);
    process.exit(1);
  }

  console.log(`[Restore] Reading backup file: ${backupFilePath}...`);
  const content = fs.readFileSync(backupFilePath, 'utf8');

  // Verify backup header integrity
  if (!content.includes('CyberShield Database Backup')) {
    console.error('[Restore Error] File does not contain valid CyberShield backup header.');
    process.exit(1);
  }

  // Verify target database match in backup header
  const headerDbMatch = content.match(/-- Target Database: ([a-zA-Z0-9_-]+)/);
  const sourceDb = headerDbMatch ? headerDbMatch[1] : null;

  if (sourceDb && sourceDb !== targetDb && !overrideDbArg) {
    console.error(`\n[Restore Safety Mismatch] Backup file was generated from database "${sourceDb}", but target is "${targetDb}".`);
    console.error(`To intentionally restore into a different database, pass --override-target-db alongside --confirm.\n`);
    process.exit(1);
  }

  if (!confirmArg) {
    console.warn(`\n[SAFETY WARNING] You are attempting to restore database "${targetDb}" from:`);
    console.warn(`  ${backupFilePath} (${(fileStats.size / 1024).toFixed(2)} KB)`);
    console.warn(`This operation will replace existing tables and data in "${targetDb}".`);
    console.warn(`To execute this restore, you must append the --confirm flag:`);
    console.warn(`  node server/scripts/restoreDb.js --file="${fileArg}" --db="${targetDb}" --confirm\n`);
    process.exit(1);
  }

  const sslConfig = buildDbSslConfig(process.env);
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: targetDb,
    multipleStatements: true,
    ...(sslConfig ? { ssl: sslConfig } : {}),
  });

  try {
    console.log(`[Restore] Executing SQL restore into database "${targetDb}"...`);
    await connection.query(content);
    console.log(`[Restore Succeeded] Database "${targetDb}" has been successfully restored from backup.`);
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  restoreBackup()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Restore Error]:', err.message);
      process.exit(1);
    });
}

module.exports = { restoreBackup };
