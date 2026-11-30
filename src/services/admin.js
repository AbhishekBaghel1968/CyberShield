/**
 * CyberShield Phase 5.4 — Admin API Service
 *
 * Provides typed, error-normalised frontend calls to the read-only
 * administrative backend APIs:
 *   - GET /api/admin/stats
 *   - GET /api/admin/users
 *   - GET /api/admin/scans
 *   - GET /api/admin/analytics
 *
 * Uses the shared apiClient with withCredentials: true so the
 * HttpOnly JWT authentication cookie is sent automatically.
 */

import apiClient from './apiClient';

/**
 * Normalises an Axios error into a standard Error object with status and data.
 */
function normaliseAdminError(err) {
  if (err.response) {
    const body = err.response.data;
    const msg =
      body?.error ??
      body?.errors?.[0]?.msg ??
      body?.message ??
      `Admin API error (${err.response.status})`;

    const error = new Error(msg);
    error.status = err.response.status;
    error.data = body;
    error.isDbUnavailable = err.response.status === 503;
    error.isForbidden = err.response.status === 403;
    error.isUnauthorized = err.response.status === 401;
    return error;
  }

  if (err.request) {
    const networkErr = new Error(
      'Backend server is unreachable. Check that it is running on port 5000.'
    );
    networkErr.status = 0;
    return networkErr;
  }

  return err;
}

/**
 * Fetches high-level administrative statistics:
 * totalUsers, totalScans, highRiskScans (risk_score >= 60), scansLast24h,
 * scans byType, scans byRisk.
 *
 * @returns {Promise<{
 *   totalUsers: number,
 *   totalScans: number,
 *   highRiskScans: number,
 *   scansLast24h: number,
 *   byType: { url: number, sms: number, email: number, upi: number },
 *   byRisk: { 'Low Risk Indicators': number, 'Suspicious': number, 'High Risk Indicators': number }
 * }>}
 */
export async function getAdminStats() {
  try {
    const { data } = await apiClient.get('/api/admin/stats');
    return data.data;
  } catch (err) {
    throw normaliseAdminError(err);
  }
}

/**
 * Fetches paginated registered users with optional search and role filter.
 * Safe fields only: id, name, email, role, createdAt, scanCount.
 *
 * @param {object} [params]
 * @param {number} [params.page=1]
 * @param {number} [params.limit=20]
 * @param {string} [params.search]
 * @param {'user'|'admin'} [params.role]
 * @returns {Promise<{
 *   data: Array<{
 *     id: number,
 *     name: string,
 *     email: string,
 *     role: 'user'|'admin',
 *     createdAt: string,
 *     scanCount: number
 *   }>,
 *   pagination: { page: number, limit: number, total: number, totalPages: number }
 * }>}
 */
export async function getAdminUsers({ page = 1, limit = 20, search, role } = {}) {
  try {
    const queryParams = new URLSearchParams();
    if (page) queryParams.set('page', String(page));
    if (limit) queryParams.set('limit', String(limit));
    if (search && search.trim()) queryParams.set('search', search.trim());
    if (role && (role === 'user' || role === 'admin')) queryParams.set('role', role);

    const qs = queryParams.toString();
    const url = `/api/admin/users${qs ? `?${qs}` : ''}`;
    const { data } = await apiClient.get(url);
    return data;
  } catch (err) {
    throw normaliseAdminError(err);
  }
}

/**
 * Fetches paginated scan records across all users with optional filters.
 * Preserves scans where user_id is NULL.
 *
 * @param {object} [params]
 * @param {number} [params.page=1]
 * @param {number} [params.limit=20]
 * @param {'url'|'sms'|'email'|'upi'} [params.scanType]
 * @param {string} [params.riskCategory]
 * @param {number} [params.userId]
 * @param {'24h'|'7d'|'30d'} [params.period]
 * @returns {Promise<{
 *   data: Array<{
 *     id: number,
 *     userId: number|null,
 *     userName: string|null,
 *     userEmail: string|null,
 *     scanType: 'url'|'sms'|'email'|'upi',
 *     inputSummary: string,
 *     riskScore: number,
 *     riskCategory: string,
 *     indicators: Array<{ id: string, label: string, weight: number }>,
 *     createdAt: string
 *   }>,
 *   pagination: { page: number, limit: number, total: number, totalPages: number }
 * }>}
 */
export async function getAdminScans({
  page = 1,
  limit = 20,
  scanType,
  riskCategory,
  userId,
  period,
} = {}) {
  try {
    const queryParams = new URLSearchParams();
    if (page) queryParams.set('page', String(page));
    if (limit) queryParams.set('limit', String(limit));
    if (scanType) queryParams.set('scanType', scanType);
    if (riskCategory && riskCategory.trim()) queryParams.set('riskCategory', riskCategory.trim());
    if (userId) queryParams.set('userId', String(userId));
    if (period) queryParams.set('period', period);

    const qs = queryParams.toString();
    const url = `/api/admin/scans${qs ? `?${qs}` : ''}`;
    const { data } = await apiClient.get(url);
    return data;
  } catch (err) {
    throw normaliseAdminError(err);
  }
}

/**
 * Fetches threat analytics and daily trends for a given time window (1–90 days).
 *
 * @param {object} [params]
 * @param {number} [params.days=30]
 * @returns {Promise<{
 *   days: number,
 *   totalScans: number,
 *   highRiskCount: number,
 *   dailyTrends: Array<{ date: string, scanCount: number, highRiskCount: number }>,
 *   avgRiskByType: Array<{ scanType: string, avgRiskScore: number, totalScans: number }>
 * }>}
 */
export async function getAdminAnalytics({ days = 30 } = {}) {
  try {
    const queryParams = new URLSearchParams();
    if (days) queryParams.set('days', String(days));

    const url = `/api/admin/analytics?${queryParams.toString()}`;
    const { data } = await apiClient.get(url);
    return data.data;
  } catch (err) {
    throw normaliseAdminError(err);
  }
}

/**
 * Fetches geolocated threat scans and summary telemetry for the Admin Geospatial Map.
 *
 * @param {object} [params]
 * @param {number} [params.page=1]
 * @param {number} [params.limit=50]
 * @param {'GPS'|'GEO_IP'} [params.source]
 * @param {'High Risk Indicators'|'Suspicious'|'Low Risk Indicators'} [params.riskCategory]
 * @param {'24h'|'7d'|'30d'} [params.period]
 * @returns {Promise<{
 *   data: Array<{
 *     id: number,
 *     scanId: number,
 *     source: 'GPS'|'GEO_IP',
 *     latitude: number|null,
 *     longitude: number|null,
 *     accuracyMeters: number|null,
 *     city: string|null,
 *     region: string|null,
 *     country: string|null,
 *     countryCode: string|null,
 *     capturedAt: string,
 *     scanType: string,
 *     riskScore: number,
 *     riskCategory: string,
 *     inputSummary: string,
 *     scanCreatedAt: string,
 *     userName: string|null,
 *     userEmail: string|null
 *   }>,
 *   stats: {
 *     total: number,
 *     gpsCount: number,
 *     geoIpCount: number,
 *     highRiskCount: number
 *   },
 *   pagination: {
 *     page: number,
 *     limit: number,
 *     total: number,
 *     totalPages: number
 *   }
 * }>}
 */
export async function getAdminLocations({
  page = 1,
  limit = 50,
  source,
  riskCategory,
  scanType,
  city,
  state,
  startDate,
  endDate,
  period,
} = {}) {
  try {
    const queryParams = new URLSearchParams();
    if (page) queryParams.set('page', String(page));
    if (limit) queryParams.set('limit', String(limit));
    if (source && (source === 'GPS' || source === 'GEO_IP')) {
      queryParams.set('source', source);
    }
    if (riskCategory && riskCategory.trim()) {
      queryParams.set('riskCategory', riskCategory.trim());
    }
    if (scanType && ['url', 'sms', 'email', 'upi'].includes(scanType)) {
      queryParams.set('scanType', scanType);
    }
    if (city && city.trim()) queryParams.set('city', city.trim());
    if (state && state.trim()) queryParams.set('state', state.trim());
    if (startDate) queryParams.set('startDate', startDate);
    if (endDate) queryParams.set('endDate', endDate);
    if (period && ['24h', '7d', '30d'].includes(period)) {
      queryParams.set('period', period);
    }

    const qs = queryParams.toString();
    const url = `/api/admin/locations${qs ? `?${qs}` : ''}`;
    const { data } = await apiClient.get(url);
    return data;
  } catch (err) {
    throw normaliseAdminError(err);
  }
}

/**
 * Fetches user-submitted Fraud Incident Reports & Reported Fraud Locations
 * (strictly separate from device GPS scan_locations telemetry).
 */
export async function getAdminIncidents({
  page = 1,
  limit = 50,
  city,
  state,
  fraudCategory,
  scanType,
  riskCategory,
  startDate,
  endDate,
  hasCoordinates,
} = {}) {
  try {
    const queryParams = new URLSearchParams();
    if (page) queryParams.set('page', String(page));
    if (limit) queryParams.set('limit', String(limit));
    if (city && city.trim()) queryParams.set('city', city.trim());
    if (state && state.trim()) queryParams.set('state', state.trim());
    if (fraudCategory && fraudCategory.trim()) queryParams.set('fraudCategory', fraudCategory.trim());
    if (scanType && ['url', 'sms', 'email', 'upi'].includes(scanType)) {
      queryParams.set('scanType', scanType);
    }
    if (riskCategory && riskCategory.trim()) queryParams.set('riskCategory', riskCategory.trim());
    if (startDate) queryParams.set('startDate', startDate);
    if (endDate) queryParams.set('endDate', endDate);
    if (hasCoordinates === 'true' || hasCoordinates === 'false') {
      queryParams.set('hasCoordinates', hasCoordinates);
    }

    const qs = queryParams.toString();
    const url = `/api/admin/incidents${qs ? `?${qs}` : ''}`;
    const { data } = await apiClient.get(url);
    return data;
  } catch (err) {
    throw normaliseAdminError(err);
  }
}


