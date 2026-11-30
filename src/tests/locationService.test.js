/**
 * CyberShield — One-Time Consent & Mandatory Fresh GPS Location Service Tests (Vitest)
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
  hasUserAppConsent,
  persistUserAppConsent,
  captureFreshGpsLocation,
  captureLocationWithConsent,
} from '../services/locationService';

describe('Location Service — Per-User App Consent & Mandatory Fresh GPS (Frontend)', () => {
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

  describe('Application-Level Consent Separation (No Coordinates Stored)', () => {
    it('clears legacy global key and separates consent per authenticated user', () => {
      globalThis.localStorage.setItem('cybershield_location_consent', 'true');
      expect(getLocationConsent()).toBe(false);
      expect(globalThis.localStorage.getItem('cybershield_location_consent')).toBeNull();

      expect(hasUserAppConsent({ id: 42, locationConsent: false })).toBe(false);
      persistUserAppConsent(42, true);
      expect(hasUserAppConsent({ id: 42, locationConsent: false })).toBe(true);
      expect(hasUserAppConsent({ id: 99, locationConsent: false })).toBe(false);

      persistUserAppConsent(42, false);
      expect(hasUserAppConsent({ id: 42, locationConsent: false })).toBe(false);
    });

    it('setLocationConsent remains disabled as legacy no-op', () => {
      expect(setLocationConsent(true)).toBe(false);
    });
  });

  describe('captureFreshGpsLocation', () => {
    it('blocks capture when explicit application consent is false', async () => {
      const result = await captureFreshGpsLocation(false);
      expect(result.allowed).toBe(false);
      expect(result.status).toBe('denied');
      expect(result.gpsStatus).toBe(GPS_STATUS.CONSENT_REQUIRED);
      expect(result.consentGiven).toBe(false);
      expect(result.allowGeoIpFallback).toBe(false);
    });

    it('requests fresh GPS with maximumAge: 0 and emits lowercase status "granted" for API schema alignment', async () => {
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
      expect(result.status).toBe('granted');
      expect(result.gpsStatus).toBe(GPS_STATUS.GRANTED);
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

    it('retries standard accuracy (still maximumAge: 0) when high-accuracy times out on desktop hardware', async () => {
      const spy = vi
        .spyOn(navigator.geolocation, 'getCurrentPosition')
        .mockImplementationOnce((_, errorCallback) => {
          errorCallback({ code: 3, message: 'Timeout' });
        })
        .mockImplementationOnce((successCallback) => {
          successCallback({
            coords: { latitude: 28.6139, longitude: 77.209, accuracy: 35 },
            timestamp: 1700000005000,
          });
        });

      const result = await captureFreshGpsLocation(true);
      expect(spy).toHaveBeenCalledTimes(2);
      expect(spy.mock.calls[1][2]).toMatchObject({
        enableHighAccuracy: false,
        maximumAge: 0,
      });
      expect(result.allowed).toBe(true);
      expect(result.status).toBe('granted');
      expect(result.latitude).toBe(28.6139);
    });

    it('blocks scan immediately on PERMISSION_DENIED without retry or Geo-IP fallback', async () => {
      const spy = vi.spyOn(navigator.geolocation, 'getCurrentPosition').mockImplementation(
        (_, errorCallback) => {
          errorCallback({ code: 1, message: 'User denied Geolocation' });
        }
      );

      const result = await captureLocationWithConsent(true);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(result.allowed).toBe(false);
      expect(result.status).toBe('denied');
      expect(result.gpsStatus).toBe(GPS_STATUS.DENIED);
      expect(result.consentGiven).toBe(false);
      expect(result.allowGeoIpFallback).toBe(false);
      expect(result.gpsDenied).toBe(true);
      expect(result.guidance).toContain('Allow');
    });

    it('blocks scan without Geo-IP fallback when GPS times out', async () => {
      vi.spyOn(navigator.geolocation, 'getCurrentPosition').mockImplementation(
        (_, errorCallback) => {
          errorCallback({ code: 3, message: 'Timeout expired' });
        }
      );

      const result = await captureFreshGpsLocation(true);
      expect(result.allowed).toBe(false);
      expect(result.gpsStatus).toBe(GPS_STATUS.TIMEOUT);
      expect(result.allowGeoIpFallback).toBe(false);
      expect(result.gpsDenied).toBe(true);
    });

    it('blocks scan when browser geolocation API is unsupported', async () => {
      delete globalThis.navigator.geolocation;
      expect(isGeolocationSupported()).toBe(false);

      const result = await captureFreshGpsLocation(true);
      expect(result.allowed).toBe(false);
      expect(result.gpsStatus).toBe(GPS_STATUS.UNSUPPORTED);
      expect(result.allowGeoIpFallback).toBe(false);
      expect(result.gpsDenied).toBe(true);
    });
  });
});
