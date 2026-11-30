/**
 * CyberShield Phase 5.5 — Geo-IP Fallback Service
 *
 * Provides safe, server-side approximate IP geolocation when GPS is unavailable:
 *  - Sanitises client IP and rejects private/loopback/reserved addresses.
 *  - Uses reputable provider with optional API key in environment variables.
 *  - Strict 3-second timeout to ensure scan analysis is never delayed.
 *  - Never persists or exposes the raw client IP address.
 */

'use strict';

// In-memory Geo-IP TTL Cache to avoid redundant external network round trips
const geoIpCache = new Map();
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_CACHE_SIZE = 1000;

function getCachedGeoIp(ip) {
  const entry = geoIpCache.get(ip);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    geoIpCache.delete(ip);
    return null;
  }
  return entry.data;
}

function setCachedGeoIp(ip, data) {
  if (geoIpCache.size >= MAX_CACHE_SIZE) {
    const oldest = geoIpCache.keys().next().value;
    if (oldest) geoIpCache.delete(oldest);
  }
  geoIpCache.set(ip, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

function clearGeoIpCache() {
  geoIpCache.clear();
}

/**
 * Checks whether an IP address is private, loopback, or reserved (RFC 1918, RFC 3927, RFC 4193).
 * External geolocation requests must never be sent for these addresses.
 */
function isPrivateOrReservedIp(rawIp) {
  if (!rawIp || typeof rawIp !== 'string') return true;

  const ip = rawIp.replace(/^::ffff:/, '').trim().toLowerCase();

  // Loopback and local
  if (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip === 'localhost' ||
    ip.startsWith('127.')
  ) {
    return true;
  }

  // Link-local
  if (ip.startsWith('169.254.') || ip.startsWith('fe80:')) {
    return true;
  }

  // Private IPv4 ranges: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
  if (ip.startsWith('10.')) return true;
  if (ip.startsWith('192.168.')) return true;

  if (ip.startsWith('172.')) {
    const parts = ip.split('.');
    if (parts.length >= 2) {
      const second = parseInt(parts[1], 10);
      if (second >= 16 && second <= 31) return true;
    }
  }

  // Private IPv6 (Unique Local Addresses fc00::/7)
  if (ip.startsWith('fc') || ip.startsWith('fd')) {
    return true;
  }

  return false;
}

/**
 * Extracts and sanitises the client IP address from Express req object.
 * Checks x-forwarded-for (first client hop) and falls back to req.ip or socket.
 */
function getClientIp(req) {
  if (!req) return null;

  const forwarded = req.headers?.['x-forwarded-for'];
  if (forwarded && typeof forwarded === 'string') {
    const first = forwarded.split(',')[0].trim();
    if (first) {
      return first.replace(/^::ffff:/, '').trim();
    }
  }

  const candidate = req.ip || req.socket?.remoteAddress || null;
  if (!candidate) return null;

  return candidate.replace(/^::ffff:/, '').trim();
}

/**
 * Resolves approximate geospatial metadata for an IP address.
 * Never throws; returns null on provider failure or timeout.
 *
 * @param {string} clientIp
 * @returns {Promise<{
 *   latitude: number|null,
 *   longitude: number|null,
 *   city: string|null,
 *   region: string|null,
 *   country: string|null,
 *   country_code: string|null,
 *   location_source: 'GEO_IP'
 * } | null>}
 */
async function resolveGeoIp(clientIp) {
  if (!clientIp) return null;

  const cleanIp = clientIp.replace(/^::ffff:/, '').trim();

  // Check in-memory TTL cache first
  const cached = getCachedGeoIp(cleanIp);
  if (cached) {
    return cached;
  }

  // Guard: Never query external geolocation services for private or loopback IPs
  if (isPrivateOrReservedIp(cleanIp)) {
    // In development/test environments, provide a safe approximate local node fallback
    // so location telemetry can be tested and demonstrated end-to-end without external calls
    if (process.env.NODE_ENV !== 'production' || process.env.GEOIP_DEV_MOCK === 'true') {
      const fallbackResult = {
        latitude: 28.6139,
        longitude: 77.2090,
        accuracy_meters: null,
        city: 'New Delhi',
        region: 'Delhi',
        country: 'India',
        country_code: 'IN',
        location_source: 'GEO_IP',
      };
      setCachedGeoIp(cleanIp, fallbackResult);
      return fallbackResult;
    }
    return null;
  }

  const apiKey = process.env.GEOIP_API_KEY?.trim();
  const baseUrl = process.env.GEOIP_PROVIDER_URL?.trim();

  // Build target provider URL — enforce HTTPS-only transport in production (fail closed otherwise)
  let targetUrl;
  if (baseUrl) {
    const candidate = baseUrl.replace('{ip}', encodeURIComponent(cleanIp));
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:') {
        // Reject plaintext HTTP custom Geo-IP provider URLs to protect client IP metadata in transit
        return null;
      }
      targetUrl = candidate;
    } catch {
      return null;
    }
  } else if (apiKey) {
    targetUrl = `https://pro.ip-api.com/json/${encodeURIComponent(cleanIp)}?key=${encodeURIComponent(apiKey)}&fields=status,message,country,countryCode,regionName,city,lat,lon`;
  } else {
    // Fail closed when no HTTPS Geo-IP provider/API key is configured.
    // Never silently fall back to plaintext http://ip-api.com; scan continues without location.
    return null;
  }

  // 3-second timeout controller so risk analysis is never blocked
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);

  try {
    const response = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'CyberShield-Security-Engine/1.0',
      },
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    if (data.status === 'fail' || !data.lat || !data.lon) {
      return null;
    }

    const lat = Number(data.lat);
    const lon = Number(data.lon);

    if (Number.isNaN(lat) || Number.isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return null;
    }

    const result = {
      latitude: lat,
      longitude: lon,
      accuracy_meters: null, // Unknown for Geo-IP
      city: data.city ? String(data.city).slice(0, 100) : null,
      region: data.regionName ? String(data.regionName).slice(0, 100) : null,
      country: data.country ? String(data.country).slice(0, 100) : null,
      country_code: data.countryCode ? String(data.countryCode).slice(0, 10) : null,
      location_source: 'GEO_IP',
    };

    setCachedGeoIp(cleanIp, result);
    return result;
  } catch {
    clearTimeout(timeoutId);
    return null;
  }
}

module.exports = {
  isPrivateOrReservedIp,
  getClientIp,
  resolveGeoIp,
  clearGeoIpCache,
};
