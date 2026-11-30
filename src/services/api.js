/**
 * CyberShield Phase 4 — Backend API Service (Frontend)
 *
 * Thin wrapper for scan-related and health API calls.
 * Uses the shared apiClient (withCredentials: true) so the HttpOnly
 * auth cookie is sent automatically with every request.
 *
 * Usage:
 *   import { saveScanResult, getScanHistory, checkHealth } from '../services/api';
 *
 * All functions return data on success, or throw an error with a
 * user-friendly .message and a numeric .status property.
 *
 * Privacy rules (mirrored from backend):
 *   - Never send full SMS/email body, OTPs, PINs, or banking passwords.
 *   - Only send the fields defined in the payload spec below.
 */

import apiClient from './apiClient';

// ── Error normaliser ──────────────────────────────────────────────────────

function normaliseError(err) {
  if (err.response) {
    const body = err.response.data;
    const validationDetail = Array.isArray(body?.errors) && body.errors.length > 0
      ? body.errors.map((e) => e.msg || e.message).filter(Boolean).join(' ')
      : null;
    const msg =
      body?.error ??
      validationDetail ??
      body?.message ??
      `Server error (${err.response.status})`;
    const error = new Error(msg);
    error.status = err.response.status;
    error.data = body;
    return error;
  }
  if (err.request) {
    return new Error(
      'Backend server is unreachable. Check that it is running on port 5000.'
    );
  }
  return err;
}

// ── Health check ──────────────────────────────────────────────────────────

/**
 * Checks whether the backend is reachable and the database is connected.
 * @returns {Promise<{ status: string, database: string, timestamp: string }>}
 */
export async function checkHealth() {
  try {
    const { data } = await apiClient.get('/api/health');
    return data;
  } catch (err) {
    throw normaliseError(err);
  }
}

// ── Save a scan result ────────────────────────────────────────────────────

/**
 * Sends a scan result to the backend for persistence.
 * Requires the user to be authenticated (cookie is sent automatically).
 *
 * @param {object} params
 * @param {'url'|'sms'|'email'|'upi'} params.scanType
 * @param {number}  params.riskScore       — 0 to 100
 * @param {string}  params.riskCategory    — e.g. "High Risk Indicators"
 * @param {Array}   params.indicators      — array of {id, label, weight}
 * @param {string}  [params.inputSummary]  — minimal, non-sensitive summary
 * @param {object}  [params.location]      — optional GPS/Geo-IP location payload
 * @returns {Promise<{ id: number, scanType: string, createdAt: string }>}
 */
export const FRAUD_CATEGORIES = [
  'Phishing URL',
  'SMS / Smishing',
  'Email Scam',
  'UPI / Payment Fraud',
  'Fake Customer Care / Support',
  'Impersonation / KYC Scam',
  'Job / Lottery Scam',
  'Other Digital Fraud',
];

/**
 * Sends a scan result to the backend for persistence.
 * Requires the user to be authenticated and enforces mandatory fresh GPS coordinates.
 *
 * @param {object} params
 * @param {'url'|'sms'|'email'|'upi'} params.scanType
 * @param {number}  params.riskScore       — 0 to 100
 * @param {string}  params.riskCategory    — e.g. "High Risk Indicators"
 * @param {Array}   params.indicators      — array of {id, label, weight}
 * @param {string}  [params.inputSummary]  — minimal, non-sensitive summary
 * @param {object}  params.location        — fresh GPS location payload (required by default)
 * @param {boolean} [params.requireGps=true]
 * @returns {Promise<{ success: boolean, data: object }>}
 */
export async function saveScanResult({
  scanType,
  riskScore,
  riskCategory,
  indicators,
  inputSummary,
  location,
  requireGps = true,
}) {
  try {
    const safeScore = Math.min(100, Math.max(0, Math.round(Number(riskScore ?? 0))));
    const safeCategory = String(riskCategory || 'Low Risk Indicators').trim().slice(0, 50);
    const safeSummary = String(inputSummary ?? '').trim().slice(0, 512);
    const safeIndicators = (Array.isArray(indicators) ? indicators : [])
      .slice(0, 50)
      .map(({ id, label, weight }) => ({
        id: id != null ? String(id).slice(0, 80) : undefined,
        label: label != null ? String(label).slice(0, 200) : undefined,
        weight: Math.min(100, Math.max(0, Math.round(Number(weight ?? 0)))),
      }));

    const payload = {
      scanType,
      riskScore: safeScore,
      riskCategory: safeCategory,
      indicators: safeIndicators,
      inputSummary: safeSummary,
      requireGps: Boolean(requireGps),
    };

    if (location && typeof location === 'object') {
      const consentGranted = location.consentGiven === true;
      payload.location = {
        consentGiven: consentGranted,
        consent: consentGranted ? 'granted' : 'denied',
        status: consentGranted ? 'granted' : 'denied',
        source: location.source === 'GEO_IP' ? 'GEO_IP' : 'GPS',
        latitude:
          typeof location.latitude === 'number' && Number.isFinite(location.latitude)
            ? Number(location.latitude)
            : null,
        longitude:
          typeof location.longitude === 'number' && Number.isFinite(location.longitude)
            ? Number(location.longitude)
            : null,
        accuracy:
          typeof location.accuracy === 'number' && Number.isFinite(location.accuracy) && location.accuracy >= 0
            ? Number(location.accuracy)
            : null,
        capturedAt: location.capturedAt ? String(location.capturedAt).slice(0, 64) : new Date().toISOString(),
        freshCapture: Boolean(location.freshCapture ?? true),
        gpsDenied: Boolean(location.gpsDenied),
        allowGeoIpFallback: false,
        requireGps: Boolean(requireGps),
      };
    }

    const { data } = await apiClient.post('/api/scans', payload);
    return data;
  } catch (err) {
    throw normaliseError(err);
  }
}

// ── Retrieve scan history ─────────────────────────────────────────────────

/**
 * Fetches the authenticated user's paginated scan records (including own scan locations).
 *
 * @param {object} [options]
 * @param {number} [options.page=1]
 * @param {number} [options.limit=20]
 * @param {'url'|'sms'|'email'|'upi'} [options.scanType]
 * @returns {Promise<{ data: Array, summary?: object, pagination: object }>}
 */
export async function getScanHistory({ page = 1, limit = 20, scanType } = {}) {
  try {
    const params = { page, limit };
    if (scanType) params.scanType = scanType;
    const { data } = await apiClient.get('/api/scans', { params });
    return data;
  } catch (err) {
    throw normaliseError(err);
  }
}

// ── Fraud Incident Reports (User-Submitted Reported Fraud Location) ───────

/**
 * Creates an optional user-reported fraud incident with manual Reported Fraud Location.
 * Never copies device GPS automatically.
 */
export async function createFraudIncident({
  scanId = null,
  incidentCity,
  incidentState,
  incidentCountry = 'India',
  approxLatitude = null,
  approxLongitude = null,
  incidentDate,
  fraudCategory,
  transactionRef = '',
  description,
}) {
  try {
    const payload = {
      scanId: scanId ? Number(scanId) : null,
      incidentCity: incidentCity?.trim() || null,
      incidentState: incidentState?.trim() || null,
      incidentCountry: incidentCountry?.trim() || 'India',
      incidentDate,
      fraudCategory,
      transactionRef: transactionRef?.trim() || null,
      description: description?.trim() ?? '',
    };

    if (approxLatitude !== null && approxLatitude !== '' && approxLongitude !== null && approxLongitude !== '') {
      payload.approxLatitude = Number(approxLatitude);
      payload.approxLongitude = Number(approxLongitude);
    }

    const { data } = await apiClient.post('/api/incidents', payload);
    return data;
  } catch (err) {
    throw normaliseError(err);
  }
}

/**
 * Lists the authenticated user's own fraud incident reports.
 */
export async function getMyIncidents({ page = 1, limit = 20 } = {}) {
  try {
    const { data } = await apiClient.get('/api/incidents', {
      params: { page, limit },
    });
    return data;
  } catch (err) {
    throw normaliseError(err);
  }
}
