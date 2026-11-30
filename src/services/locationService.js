/**
 * CyberShield — Mandatory Fresh GPS Location Service (Frontend)
 *
 * Enforces strict privacy-first, per-scan GPS permission requirements:
 *  - Fresh GPS capture (`maximumAge: 0`) is required before EVERY scan.
 *  - Cached coordinates and persisted auto-consent across scans are disabled.
 *  - Denied, unavailable, timed-out, or unsupported geolocation MUST block scan execution.
 *  - Geo-IP is NEVER substituted when GPS permission is denied or unavailable.
 *  - Background / continuous location tracking (`watchPosition`) is NEVER used.
 */

export const GPS_STATUS = {
  GRANTED: 'GRANTED',
  DENIED: 'DENIED',
  UNAVAILABLE: 'UNAVAILABLE',
  TIMEOUT: 'TIMEOUT',
  UNSUPPORTED: 'UNSUPPORTED',
};

const CONSENT_STORAGE_KEY = 'cybershield_location_consent';

/** Clear any legacy stored consent key if present */
function clearLegacyConsent() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

/** Checks if the browser supports navigator.geolocation */
export function isGeolocationSupported() {
  return typeof navigator !== 'undefined' && 'geolocation' in navigator;
}

/**
 * Legacy helper retained for compatibility — always returns false so that
 * no automatic consent persists across scans or browser reloads.
 */
export function getLocationConsent() {
  clearLegacyConsent();
  return false;
}

/**
 * Legacy helper retained for compatibility — clears stored auto-consent
 * instead of persisting an automatic allow flag across scans.
 */
export function setLocationConsent() {
  clearLegacyConsent();
  return false;
}

/**
 * Prompts the browser for a FRESH GPS location (`maximumAge: 0`) for the current scan.
 * Requires explicit user approval (`explicitConsent === true`) on the pre-scan prompt.
 *
 * On ANY failure (denial, timeout, unavailability, missing support, missing consent):
 *  - Resolves with `allowed: false`, `consentGiven: false`, `allowGeoIpFallback: false`, `gpsDenied: true`
 *  - Never supplies cached coordinates or Geo-IP fallback.
 *
 * @param {boolean} explicitConsent — true ONLY when user clicked "Allow Location & Continue" for THIS scan
 * @returns {Promise<{
 *   allowed: boolean,
 *   status: string,
 *   consentGiven: boolean,
 *   allowGeoIpFallback: false,
 *   gpsDenied?: boolean,
 *   freshCapture?: boolean,
 *   source?: 'GPS',
 *   latitude?: number,
 *   longitude?: number,
 *   accuracy?: number,
 *   capturedAt?: string,
 *   error?: string,
 *   guidance?: string,
 * }>}
 */
export function captureFreshGpsLocation(explicitConsent = false) {
  clearLegacyConsent();

  if (explicitConsent !== true) {
    return Promise.resolve({
      allowed: false,
      status: GPS_STATUS.DENIED,
      consentGiven: false,
      allowGeoIpFallback: false,
      gpsDenied: true,
      error: 'Explicit per-scan location permission was not granted.',
      guidance: 'Click "Allow Location & Continue" to confirm GPS location permission for this scan.',
    });
  }

  if (!isGeolocationSupported()) {
    return Promise.resolve({
      allowed: false,
      status: GPS_STATUS.UNSUPPORTED,
      consentGiven: false,
      allowGeoIpFallback: false,
      gpsDenied: true,
      error: 'Browser geolocation is unavailable in this browser or context.',
      guidance: 'Use a modern HTTPS browser with location services enabled before scanning.',
    });
  }

  return new Promise((resolve) => {
    const TIMEOUT_MS = 10000;
    let settled = false;

    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({
        allowed: false,
        status: GPS_STATUS.TIMEOUT,
        consentGiven: false,
        allowGeoIpFallback: false,
        gpsDenied: true,
        error: 'GPS location request timed out before coordinates were acquired.',
        guidance: 'Ensure device location services (GPS/Wi-Fi) are enabled and click "Retry Permission".',
      });
    }, TIMEOUT_MS);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);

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
          resolve({
            allowed: false,
            status: GPS_STATUS.UNAVAILABLE,
            consentGiven: false,
            allowGeoIpFallback: false,
            gpsDenied: true,
            error: 'Received invalid GPS coordinates from browser.',
            guidance: 'Check device location settings and click "Retry Permission".',
          });
          return;
        }

        resolve({
          allowed: true,
          status: GPS_STATUS.GRANTED,
          consentGiven: true,
          allowGeoIpFallback: false,
          gpsDenied: false,
          freshCapture: true,
          requireGps: true,
          source: 'GPS',
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
          accuracy:
            typeof position.coords.accuracy === 'number' && position.coords.accuracy >= 0
              ? Math.round(position.coords.accuracy)
              : null,
          capturedAt: new Date(position.timestamp || Date.now()).toISOString(),
        });
      },
      (geoError) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);

        const code = geoError?.code;
        let status = GPS_STATUS.UNAVAILABLE;
        let guidance =
          'Turn on OS/browser location services and click "Retry Permission" to run this scan.';

        if (code === 1) {
          status = GPS_STATUS.DENIED;
          guidance =
            'Location permission was blocked. Open your browser site settings (lock icon near address bar), allow Location access for this site, and click "Retry Permission".';
        } else if (code === 3) {
          status = GPS_STATUS.TIMEOUT;
          guidance =
            'Location signal timed out. Ensure GPS or location services are turned on and click "Retry Permission".';
        }

        resolve({
          allowed: false,
          status,
          consentGiven: false,
          allowGeoIpFallback: false,
          gpsDenied: true,
          error: geoError?.message || `GPS error (${status.toLowerCase()})`,
          guidance,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 0, // Strictly require fresh GPS capture on every scan
      }
    );
  });
}

/**
 * Backward-compatible alias that delegates strictly to mandatory fresh GPS capture.
 * Never falls back to Geo-IP when GPS fails or is denied.
 */
export function captureLocationWithConsent(explicitConsent = false) {
  return captureFreshGpsLocation(explicitConsent);
}
