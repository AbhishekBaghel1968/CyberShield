/**
 * CyberShield — Server Environment Validation (MongoDB)
 *
 * Validates required environment variables before server startup:
 *  - JWT_SECRET (>= 32 chars)
 *  - MONGODB_URI (mongodb:// or mongodb+srv://)
 *  - CLIENT_ORIGIN (mandatory HTTPS in production)
 *  - COOKIE_SECURE / COOKIE_SAMESITE / TRUST_PROXY / NODE_ENV
 */

'use strict';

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

  // 4. MongoDB URI — MONGODB_URI required (or MONGODB_TEST_URI in test)
  const mongoUri = env.NODE_ENV === 'test' ? (env.MONGODB_TEST_URI || env.MONGODB_URI) : env.MONGODB_URI;
  if (!mongoUri || typeof mongoUri !== 'string' || mongoUri.trim() === '') {
    errors.push('MONGODB_URI is required for database configuration.');
  } else {
    const trimmedUri = mongoUri.trim();
    if (!trimmedUri.startsWith('mongodb://') && !trimmedUri.startsWith('mongodb+srv://')) {
      errors.push('MONGODB_URI must start with "mongodb://" or "mongodb+srv://".');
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

  return {
    valid: errors.length === 0,
    errors,
  };
}

function assertEnv(env = process.env) {
  const { valid, errors } = validateEnv(env);
  if (!valid) {
    throw new Error(
      `[CyberShield Startup Blocked] Invalid environment configuration:\n  - ${errors.join('\n  - ')}`
    );
  }
}

module.exports = { validateEnv, assertEnv };
