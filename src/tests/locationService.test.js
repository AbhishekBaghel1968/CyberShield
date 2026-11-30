/**
 * CyberShield — Mandatory Fresh GPS Location Service Tests (Vitest)
 *
 * Verifies:
 *  - No persistent auto-consent across scans (`localStorage` key cleared / returns false).
 *  - Mandatory `maximumAge: 0` fresh GPS capture on every call.
 *  - Explicit rejection when permission is omitted, denied, timed out, unavailable, or unsupported.
 *  - Zero silent Geo-IP fallback when GPS is denied or unavailable.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

globalThis.window = globalThis;
let store = {};
globalThis.localStorage = {
  getItem: (key) => store[key] ?? null,
  setItem: (key, val) => {
    store[key] = String(val);
  },
  removeItem: (key) => {
    delete store[key];
  },
  clear: () => {
    store = {};
  },
};

if (!globalThis.navigator) {
  globalThis.navigator = {};
}
globalThis.navigator.geolocation = {
  getCurrentPosition: vi.fn(),
};

import {
  GPS_STATUS,
  isGeolocationSupported,
  getLocationConsent,
  setLocationConsent,
  captureFreshGpsLocation,
  captureLocationWithConsent,
} from '../services/locationService';

describe('Mandatory Fresh GPS Location Service (Frontend)', () => {
  beforeEach(() => {
    globalThis.localStorage.clear();
    globalThis.navigator.geolocation = {
      getCurrentPosition: vi.fn(),
    };
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.localStorage.clear();
  });

  describe('No Auto-Consent Persistence Across Scans', () => {
    it('always returns false from getLocationConsent and clears stored key', () => {
      globalThis.localStorage.setItem('cybershield_location_consent', 'true');
      expect(getLocationConsent()).toBe(false);
      expect(globalThis.localStorage.getItem('cybershield_location_consent')).toBeNull();
    });

    it('setLocationConsent does not persist automatic allow state', () => {
      expect(setLocationConsent(true)).toBe(false);
      expect(getLocationConsent()).toBe(false);
      expect(globalThis.localStorage.getItem('cybershield_location_consent')).toBeNull();
    });
  });

  describe('captureFreshGpsLocation', () => {
    it('blocks capture when explicit per-scan consent is false', async () => {
      const result = await captureFreshGpsLocation(false);
      expect(result.allowed).toBe(false);
      expect(result.status).toBe(GPS_STATUS.DENIED);
      expect(result.consentGiven).toBe(false);
      expect(result.allowGeoIpFallback).toBe(false);
      expect(result.gpsDenied).toBe(true);
    });

    it('requests fresh GPS with maximumAge: 0 and resolves coordinates on success', async () => {
      const mockPosition = {
        coords: {
          latitude: 19.0760123,
          longitude: 72.8777123,
          accuracy: 12.4,
        },
        timestamp: 1700000000000,
      };

      const spy = vi
        .spyOn(navigator.geolocation, 'getCurrentPosition')
        .mockImplementation((successCallback) => {
          successCallback(mockPosition);
        });

      const result = await captureFreshGpsLocation(true);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][2]).toMatchObject({
        enableHighAccuracy: true,
        maximumAge: 0,
      });

      expect(result.allowed).toBe(true);
      expect(result.status).toBe(GPS_STATUS.GRANTED);
      expect(result.consentGiven).toBe(true);
      expect(result.allowGeoIpFallback).toBe(false);
      expect(result.gpsDenied).toBe(false);
      expect(result.freshCapture).toBe(true);
      expect(result.requireGps).toBe(true);
      expect(result.source).toBe('GPS');
      expect(result.latitude).toBe(19.076012);
      expect(result.longitude).toBe(72.877712);
      expect(result.accuracy).toBe(12);
      expect(result.capturedAt).toBe(new Date(1700000000000).toISOString());
    });

    it('blocks scan and NEVER substitutes Geo-IP when browser GPS permission is denied', async () => {
      vi.spyOn(navigator.geolocation, 'getCurrentPosition').mockImplementation(
        (_, errorCallback) => {
          errorCallback({ code: 1, message: 'User denied Geolocation' });
        }
      );

      const result = await captureLocationWithConsent(true);
      expect(result.allowed).toBe(false);
      expect(result.status).toBe(GPS_STATUS.DENIED);
      expect(result.consentGiven).toBe(false);
      expect(result.allowGeoIpFallback).toBe(false);
      expect(result.gpsDenied).toBe(true);
      expect(result.error).toBe('User denied Geolocation');
      expect(result.guidance).toContain('Retry Permission');
    });

    it('blocks scan without Geo-IP fallback when GPS times out', async () => {
      vi.spyOn(navigator.geolocation, 'getCurrentPosition').mockImplementation(
        (_, errorCallback) => {
          errorCallback({ code: 3, message: 'Timeout expired' });
        }
      );

      const result = await captureFreshGpsLocation(true);
      expect(result.allowed).toBe(false);
      expect(result.status).toBe(GPS_STATUS.TIMEOUT);
      expect(result.allowGeoIpFallback).toBe(false);
      expect(result.gpsDenied).toBe(true);
    });

    it('blocks scan when browser geolocation API is unsupported', async () => {
      delete globalThis.navigator.geolocation;
      expect(isGeolocationSupported()).toBe(false);

      const result = await captureFreshGpsLocation(true);
      expect(result.allowed).toBe(false);
      expect(result.status).toBe(GPS_STATUS.UNSUPPORTED);
      expect(result.allowGeoIpFallback).toBe(false);
      expect(result.gpsDenied).toBe(true);
    });
  });
});
