/**
 * CyberShield Phase 4.3 & 5.9.4 — Server Environment Validation
 *
 * Validates required environment variables before server startup.
 * Enforces explicit staging vs. production cookie security and SSL cert rules.
 * Ensures non-sensitive reporting: never logs passwords or secrets.
 */

'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Validates configuration values in `env` (defaults to process.env).
 * @param {Record<string, string | undefined>} [env=process.env]
 * @returns {{ valid: boolean, errors: string[] }}
 */
function validateEnv(env = process.env) {
  const errors = [];

  // 1. JWT_SECRET — required, minimum 32 characters
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || typeof jwtSecret !== 'string' || jwtSecret.trim() === '') {
    errors.push('JWT_SECRET is required.');
  } else if (jwtSecret.trim().length < 32) {
    errors.push('JWT_SECRET must be at least 32 characters long for cryptographic security.');
  }

  // 2. PORT — optional, 1-65535
  if (env.PORT !== undefined && env.PORT !== '') {
    const port = Number(env.PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      errors.push('PORT must be an integer between 1 and 65535.');
    }
  }

  const isProd = env.NODE_ENV === 'production';

  // 3. CLIENT_ORIGIN — mandatory in production (HTTPS required); optional in dev/test/staging
  if (isProd && (!env.CLIENT_ORIGIN || env.CLIENT_ORIGIN.trim() === '')) {
    errors.push('CLIENT_ORIGIN is required when NODE_ENV is "production".');
  }

  if (env.CLIENT_ORIGIN !== undefined && env.CLIENT_ORIGIN !== '') {
    const origins = env.CLIENT_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
    if (origins.length === 0) {
      errors.push('CLIENT_ORIGIN must be a valid URL (e.g. http://localhost:5173).');
    } else {
      for (const origin of origins) {
        try {
          const url = new URL(origin);
          if (isProd && url.protocol !== 'https:') {
            errors.push('CLIENT_ORIGIN must use https: protocol when NODE_ENV is "production".');
            break;
          }
          if (!['http:', 'https:'].includes(url.protocol)) {
            errors.push('CLIENT_ORIGIN must use http: or https: protocol.');
            break;
          }
        } catch {
          errors.push('CLIENT_ORIGIN must be a valid URL (e.g. http://localhost:5173).');
          break;
        }
      }
    }
  }

  // 4. Database configuration — DB_HOST, DB_USER, DB_NAME required; DB_PORT integer 1-65535
  if (env.DB_HOST === undefined || typeof env.DB_HOST !== 'string' || env.DB_HOST.trim() === '') {
    errors.push('DB_HOST is required for database configuration.');
  }

  if (env.DB_USER === undefined || typeof env.DB_USER !== 'string' || env.DB_USER.trim() === '') {
    errors.push('DB_USER is required for database configuration.');
  }

  if (env.DB_NAME === undefined || typeof env.DB_NAME !== 'string' || env.DB_NAME.trim() === '') {
    errors.push('DB_NAME is required for database configuration.');
  }

  if (env.DB_PORT !== undefined && env.DB_PORT !== '') {
    const dbPort = Number(env.DB_PORT);
    if (!Number.isInteger(dbPort) || dbPort < 1 || dbPort > 65535) {
      errors.push('DB_PORT must be an integer between 1 and 65535.');
    }
  }

  // 5. NODE_ENV — optional, explicit environment tier
  const validEnvs = ['development', 'production', 'staging', 'test'];
  if (env.NODE_ENV !== undefined && env.NODE_ENV !== '') {
    if (!validEnvs.includes(env.NODE_ENV)) {
      errors.push(`NODE_ENV must be one of: ${validEnvs.join(', ')}.`);
    }
  }

  // 6. COOKIE_SECURE — optional boolean string; forbidden as "false" in production
  if (env.COOKIE_SECURE !== undefined && env.COOKIE_SECURE !== '') {
    if (!['true', 'false'].includes(env.COOKIE_SECURE)) {
      errors.push('COOKIE_SECURE must be "true" or "false".');
    }
  }

  if (env.NODE_ENV === 'production' && env.COOKIE_SECURE === 'false') {
    errors.push(
      'COOKIE_SECURE cannot be "false" when NODE_ENV is "production". Use HTTPS or NODE_ENV="staging" for local HTTP staging.'
    );
  }

  // 7. COOKIE_SAMESITE — optional, strict | lax | none (none requires Secure=true)
  const normalizedSameSite = env.COOKIE_SAMESITE?.toLowerCase().trim();
  if (env.COOKIE_SAMESITE !== undefined && env.COOKIE_SAMESITE !== '') {
    const allowedSameSite = ['strict', 'lax', 'none'];
    if (!allowedSameSite.includes(normalizedSameSite)) {
      errors.push(`COOKIE_SAMESITE must be one of: ${allowedSameSite.join(', ')}.`);
    } else if (normalizedSameSite === 'none') {
      const effectiveSecure =
        env.NODE_ENV === 'production' ? env.COOKIE_SECURE !== 'false' : env.COOKIE_SECURE === 'true';
      if (!effectiveSecure) {
        errors.push('COOKIE_SAMESITE="none" requires COOKIE_SECURE="true" (HTTPS).');
      }
    }
  }

  // 8. TRUST_PROXY — optional, validate numeric hops if numeric
  if (env.TRUST_PROXY !== undefined && env.TRUST_PROXY !== '') {
    const rawTrust = env.TRUST_PROXY.trim();
    if (!isNaN(Number(rawTrust)) && (!Number.isInteger(Number(rawTrust)) || Number(rawTrust) < 0)) {
      errors.push('TRUST_PROXY numeric hop count must be a non-negative integer.');
    }
  }

  // 9. DB_SSL, DB_SSL_REJECT_UNAUTHORIZED & CA certificate path validation
  if (env.DB_SSL !== undefined && env.DB_SSL !== '') {
    if (!['true', 'false'].includes(env.DB_SSL)) {
      errors.push('DB_SSL must be "true" or "false".');
    }
  }

  if (env.DB_SSL_REJECT_UNAUTHORIZED !== undefined && env.DB_SSL_REJECT_UNAUTHORIZED !== '') {
    if (!['true', 'false'].includes(env.DB_SSL_REJECT_UNAUTHORIZED)) {
      errors.push('DB_SSL_REJECT_UNAUTHORIZED must be "true" or "false".');
    }
  }

  if (isProd && env.DB_SSL !== 'true') {
    errors.push(
      'DB_SSL must be "true" when NODE_ENV is "production" to prevent plaintext database connections.'
    );
  }

  if (isProd && env.DB_SSL_REJECT_UNAUTHORIZED === 'false') {
    errors.push(
      'DB_SSL_REJECT_UNAUTHORIZED cannot be "false" when NODE_ENV is "production". TLS certificate verification is mandatory.'
    );
  }

  if (env.SKIP_STARTUP_MIGRATIONS !== undefined && env.SKIP_STARTUP_MIGRATIONS !== '') {
    if (!['true', 'false'].includes(env.SKIP_STARTUP_MIGRATIONS)) {
      errors.push('SKIP_STARTUP_MIGRATIONS must be "true" or "false".');
    }
  }

  if (env.DB_SSL === 'true') {
    const caPath = env.DB_CA_CERT_PATH?.trim();
    const caInline = env.DB_CA_CERT?.trim();
    if (caPath) {
      const resolvedCa = path.isAbsolute(caPath)
        ? caPath
        : path.resolve(__dirname, '../../..', caPath);
      if (!fs.existsSync(resolvedCa)) {
        errors.push(`DB_CA_CERT_PATH file does not exist: ${caPath}`);
      }
    } else if (caInline && !caInline.replace(/\\n/g, '\n').includes('BEGIN CERTIFICATE')) {
      errors.push('DB_CA_CERT must be a valid PEM certificate containing BEGIN CERTIFICATE.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Asserts that the environment is valid. Throws an Error with non-sensitive details if invalid.
 * @param {Record<string, string | undefined>} [env=process.env]
 */
function assertEnv(env = process.env) {
  const { valid, errors } = validateEnv(env);
  if (!valid) {
    const message = [
      '[CyberShield] Startup validation failed — invalid configuration:',
      ...errors.map((e) => `  • ${e}`),
    ].join('\n');
    throw new Error(message);
  }
}

module.exports = { validateEnv, assertEnv };
