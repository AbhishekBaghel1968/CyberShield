/**
 * CyberShield — Shared Location Consent & Mandatory Fresh GPS Utility (Frontend)
 *
 * Strictly separates TWO distinct permissions:
 *   1. Application-level consent (persisted once on user account + per-user client cache)
 *      — never stores GPS coordinates and avoids showing repeated consent popups.
 *   2. Browser Geolocation permission + Fresh GPS capture (`maximumAge: 0`)
 *      — automatically requested on every scan click (no cached coordinates,
 *        no `watchPosition`, no Geo-IP fallback, ~15s bounded timeout).
 */

export const GPS_STATUS = {
  GRANTED: 'GRANTED',
  DENIED: 'DENIED',
  UNAVAILABLE: 'UNAVAILABLE',
  TIMEOUT: 'TIMEOUT',
  UNSUPPORTED: 'UNSUPPORTED',
  CONSENT_REQUIRED: 'CONSENT_REQUIRED',
};

const APP_CONSENT_PREFIX = 'cybershield_app_location_consent_u_';
const PENDING_REG_CONSENT_KEY = 'cybershield_pending_reg_location_consent';
const LEGACY_KEY = 'cybershield_location_consent';

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function clearLegacyAutoConsent() {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(LEGACY_KEY);
  } catch {
    // Ignore
  }
}

/** Checks if the browser supports navigator.geolocation */
export function isGeolocationSupported() {
  return typeof navigator !== 'undefined' && 'geolocation' in navigator;
}

/**
 * Safely queries browser permission state without triggering a prompt.
 * @returns {Promise<'granted'|'denied'|'prompt'|'unsupported'|'unknown'>}
 */
export async function getBrowserGeolocationPermissionState() {
  if (!isGeolocationSupported()) return 'unsupported';
  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const result = await navigator.permissions.query({ name: 'geolocation' });
      return result?.state || 'unknown';
    }
  } catch {
    // Some browsers throw on permissions.query
  }
  return 'unknown';
}

/**
 * Stores or revokes per-user application-level location consent flag.
 * NEVER stores GPS coordinates or cached positions.
 */
export function persistUserAppConsent(userId, granted) {
  clearLegacyAutoConsent();
  const storage = getStorage();
  if (!storage || !userId) return Boolean(granted);
  try {
    const key = `${APP_CONSENT_PREFIX}${userId}`;
    if (granted) {
      storage.setItem(key, JSON.stringify({ granted: true, updatedAt: new Date().toISOString() }));
    } else {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage error
  }
  return Boolean(granted);
}

/**
 * Checks if a given authenticated user has valid application-level consent.
 * Note: Browser geolocation permission is still checked dynamically on scan.
 */
export function hasUserAppConsent(user) {
  clearLegacyAutoConsent();
  if (!user) return false;
  if (user.locationConsent === true) return true;
  if (user.locationConsent === false && user.locationConsentExplicitlyRevoked) return false;

  const storage = getStorage();
  if (!storage || !user.id) return false;
  try {
    const raw = storage.getItem(`${APP_CONSENT_PREFIX}${user.id}`);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.granted === true;
  } catch {
    return false;
  }
}

export function setPendingRegistrationConsent(email, granted) {
  const storage = getStorage();
  if (!storage || !email) return;
  try {
    if (granted) {
      storage.setItem(
        PENDING_REG_CONSENT_KEY,
        JSON.stringify({ email: String(email).trim().toLowerCase(), granted: true })
      );
    } else {
      storage.removeItem(PENDING_REG_CONSENT_KEY);
    }
  } catch {
    // Ignore
  }
}

export function consumePendingRegistrationConsent(email) {
  const storage = getStorage();
  if (!storage || !email) return false;
  try {
    const raw = storage.getItem(PENDING_REG_CONSENT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (parsed?.email === String(email).trim().toLowerCase() && parsed?.granted === true) {
      storage.removeItem(PENDING_REG_CONSENT_KEY);
      return true;
    }
  } catch {
    // Ignore
  }
  return false;
}

/**
 * Legacy helper compatibility — returns false when no active user consent exists.
 */
export function getLocationConsent() {
  clearLegacyAutoConsent();
  return false;
}

/**
 * Legacy helper compatibility — clears legacy key safely.
 */
export function setLocationConsent() {
  clearLegacyAutoConsent();
  return false;
}

/**
 * Requests ONE-TIME fresh position from navigator.geolocation.getCurrentPosition
 * with `maximumAge: 0`. Includes single internal fallback from high-accuracy
 * to standard network-assisted geolocation (`enableHighAccuracy: false`, still
 * `maximumAge: 0`) if desktop hardware lacks GPS and times out on high-accuracy.
 */
function requestBrowserPositionOnce(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

/**
 * Acquires a FRESH GPS snapshot (`maximumAge: 0`, ~15s max timeout) for a scan.
 * Requires valid application-level consent (`explicitConsent === true`).
 *
 * Returns lowercase `status: 'granted' | 'denied'` aligned with backend schema
 * AND explicit `gpsStatus: GPS_STATUS.*` for granular UI error recovery.
 * Never returns cached GPS, never runs `watchPosition`, and never substitutes Geo-IP.
 */
export async function captureFreshGpsLocation(explicitConsent = false) {
  clearLegacyAutoConsent();

  if (explicitConsent !== true) {
    return {
      allowed: false,
      status: 'denied',
      gpsStatus: GPS_STATUS.CONSENT_REQUIRED,
      consentGiven: false,
      allowGeoIpFallback: false,
      gpsDenied: false,
      error: 'Application-level location consent is required before scanning.',
      guidance: 'Please confirm one-time location consent to enable GPS scan verification.',
    };
  }

  if (!isGeolocationSupported()) {
    return {
      allowed: false,
      status: 'denied',
      gpsStatus: GPS_STATUS.UNSUPPORTED,
      consentGiven: false,
      allowGeoIpFallback: false,
      gpsDenied: true,
      error: 'Geolocation is unsupported in this browser or non-HTTPS context.',
      guidance: 'Use a modern browser over HTTPS (or localhost) with Location Services enabled.',
    };
  }

  const WATCHDOG_MS = 15500;
  let watchdogId = null;

  const acquireTask = (async () => {
    let position = null;
    try {
      position = await requestBrowserPositionOnce({
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 0,
      });
    } catch (firstErr) {
      // Only retry standard accuracy (`maximumAge: 0` still enforced) on code 2 (UNAVAILABLE) or 3 (TIMEOUT), NEVER on code 1 (PERMISSION_DENIED).
      if (firstErr && (firstErr.code === 2 || firstErr.code === 3)) {
        position = await requestBrowserPositionOnce({
          enableHighAccuracy: false,
          timeout: 5500,
          maximumAge: 0,
        });
      } else {
        throw firstErr;
      }
    }
    return position;
  })();

  const timeoutPromise = new Promise((_, reject) => {
    watchdogId = setTimeout(() => {
      reject({ code: 3, message: 'GPS location request timed out after 15 seconds.' });
    }, WATCHDOG_MS);
  });

  try {
    const position = await Promise.race([acquireTask, timeoutPromise]);
    const lat = position?.coords?.latitude;
    const lng = position?.coords?.longitude;

    if (
      typeof lat !== 'number' ||
      typeof lng !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return {
        allowed: false,
        status: 'denied',
        gpsStatus: GPS_STATUS.UNAVAILABLE,
        consentGiven: false,
        allowGeoIpFallback: false,
        gpsDenied: true,
        error: 'Browser returned invalid GPS coordinates.',
        guidance: 'Verify device Location Services are turned on and click Retry.',
      };
    }

    return {
      allowed: true,
      status: 'granted',
      gpsStatus: GPS_STATUS.GRANTED,
      consentGiven: true,
      allowGeoIpFallback: false,
      gpsDenied: false,
      freshCapture: true,
      requireGps: true,
      source: 'GPS',
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      accuracy:
        typeof position.coords.accuracy === 'number' &&
        Number.isFinite(position.coords.accuracy) &&
        position.coords.accuracy >= 0
          ? Math.round(position.coords.accuracy)
          : null,
      capturedAt: new Date(position.timestamp || Date.now()).toISOString(),
    };
  } catch (geoError) {
    const code = geoError?.code;
    let gpsStatus = GPS_STATUS.UNAVAILABLE;
    let guidance =
      'Device location is currently unavailable. Turn on Wi-Fi or OS Location Services and click Retry.';

    if (code === 1) {
      gpsStatus = GPS_STATUS.DENIED;
      guidance =
        'Location permission was blocked by your browser. Click the lock/site-info icon next to the address bar, set Location to "Allow", and click Retry.';
    } else if (code === 3) {
      gpsStatus = GPS_STATUS.TIMEOUT;
      guidance =
        'GPS signal acquisition timed out (15s). Ensure location access is turned on for this browser and click Retry.';
    }

    return {
      allowed: false,
      status: 'denied',
      gpsStatus,
      consentGiven: false,
      allowGeoIpFallback: false,
      gpsDenied: true,
      error: geoError?.message || `GPS error (${gpsStatus.toLowerCase()})`,
      guidance,
    };
  } finally {
    if (watchdogId !== null) {
      clearTimeout(watchdogId);
    }
  }
}

/**
 * Backward-compatible alias delegating strictly to mandatory fresh GPS capture.
 */
export function captureLocationWithConsent(explicitConsent = false) {
  return captureFreshGpsLocation(explicitConsent);
}
