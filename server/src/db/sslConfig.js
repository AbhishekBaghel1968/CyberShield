/**
 * CyberShield — Shared Database Environment & TLS/SSL Configuration Helper
 *
 * Ensures consistent environment loading and strict TLS configuration across:
 *  - Express runtime pool (`server/src/db/connection.js`)
 *  - Backup utility (`server/scripts/backupDb.js`)
 *  - Restore utility (`server/scripts/restoreDb.js`)
 *
 * Security:
 *  - Certificate verification (`rejectUnauthorized: true`) is enabled by default whenever DB_SSL=true.
 *  - Validates explicit DB_CA_CERT_PATH existence to fail fast on misconfigured deployments.
 *  - Never logs or prints database passwords or certificate private contents.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

/**
 * Loads database environment variables safely without overriding pre-set process environment values
 * (except in NODE_ENV=test where server/.env.test takes strict precedence).
 */
function loadDbEnv() {
  if (process.env.NODE_ENV === 'test') {
    dotenv.config({
      path: path.resolve(__dirname, '../../.env.test'),
      override: true,
    });
    return;
  }

  const serverEnvPath = path.resolve(__dirname, '../../.env');
  const rootEnvPath = path.resolve(__dirname, '../../../.env');

  if (fs.existsSync(serverEnvPath)) {
    dotenv.config({ path: serverEnvPath, override: false });
  }
  if (fs.existsSync(rootEnvPath)) {
    dotenv.config({ path: rootEnvPath, override: false });
  }
}

/**
 * Builds mysql2-compatible TLS/SSL options from environment variables.
 * Returns undefined when DB_SSL is not enabled ('true').
 *
 * @param {Record<string, string | undefined>} [env=process.env]
 * @returns {import('tls').ConnectionOptions | undefined}
 */
function buildDbSslConfig(env = process.env) {
  if (env.NODE_ENV === 'production' && env.DB_SSL !== 'true') {
    throw new Error(
      '[Database SSL Error] DB_SSL must be "true" in production; plaintext database connections are disallowed.'
    );
  }

  if (env.DB_SSL !== 'true') {
    return undefined;
  }

  if (env.NODE_ENV === 'production' && env.DB_SSL_REJECT_UNAUTHORIZED === 'false') {
    throw new Error(
      '[Database SSL Error] DB_SSL_REJECT_UNAUTHORIZED=false is forbidden in production.'
    );
  }

  const rejectUnauthorized = env.DB_SSL_REJECT_UNAUTHORIZED !== 'false';
  const sslConfig = { rejectUnauthorized };

  const caCertPath = env.DB_CA_CERT_PATH?.trim();
  const inlineCaCert = env.DB_CA_CERT?.trim();

  if (caCertPath) {
    const resolvedPath = path.isAbsolute(caCertPath)
      ? caCertPath
      : path.resolve(__dirname, '../../..', caCertPath);
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(
        `[Database SSL Error] Configured DB_CA_CERT_PATH does not exist: ${caPathOrMsg(caCertPath)}`
      );
    }
    const pemContent = fs.readFileSync(resolvedPath, 'utf8');
    if (!pemContent.includes('BEGIN CERTIFICATE')) {
      throw new Error(
        `[Database SSL Error] Configured DB_CA_CERT_PATH is not a valid PEM certificate: ${caCertPath}`
      );
    }
    sslConfig.ca = pemContent;
  } else if (inlineCaCert) {
    const normalizedCa = inlineCaCert.replace(/\\n/g, '\n');
    if (!normalizedCa.includes('BEGIN CERTIFICATE')) {
      throw new Error(
        '[Database SSL Error] Configured DB_CA_CERT does not appear to be a valid PEM certificate.'
      );
    }
    sslConfig.ca = normalizedCa;
  }

  return sslConfig;
}

function caPathOrMsg(p) {
  return p;
}

module.exports = { loadDbEnv, buildDbSslConfig };
