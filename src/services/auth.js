/**
 * CyberShield Phase 4 — Auth Service (Frontend)
 *
 * All auth API calls. Uses the shared apiClient from api.js
 * which has withCredentials: true set — cookies are sent automatically.
 *
 * Functions:
 *   register(name, email, password) → user data
 *   login(email, password)          → user data (cookie set by server)
 *   logout()                        → clears server cookie
 *   getMe()                         → current user data (session restore)
 */

import apiClient from './apiClient';

// ── Register ──────────────────────────────────────────────────────────────

/**
 * @param {string} name
 * @param {string} email
 * @param {string} password
 * @returns {Promise<{ id, name, email, role, createdAt }>}
 * @throws if validation fails (422), duplicate email (409), or server error
 */
export async function register(name, email, password) {
  try {
    const { data } = await apiClient.post('/api/auth/register', { name, email, password });
    return data.data;
  } catch (err) {
    throw normaliseError(err);
  }
}

// ── Login ─────────────────────────────────────────────────────────────────

/**
 * @param {string} email
 * @param {string} password
 * @returns {Promise<{ id, name, email, role }>}
 * @throws on invalid credentials (401) or server error
 */
export async function login(email, password) {
  try {
    const { data } = await apiClient.post('/api/auth/login', { email, password });
    return data.data;
  } catch (err) {
    throw normaliseError(err);
  }
}

// ── Logout ────────────────────────────────────────────────────────────────

/**
 * Clears the HttpOnly cookie server-side.
 * @returns {Promise<void>}
 */
export async function logout() {
  try {
    await apiClient.post('/api/auth/logout');
  } catch {
    // Logout is best-effort — ignore network errors
  }
}

// ── Get current user ──────────────────────────────────────────────────────

/**
 * Used on mount to restore session from existing HttpOnly cookie.
 * @returns {Promise<{ id, name, email, role, createdAt }>}
 * @throws 401 if not authenticated
 */
export async function getMe() {
  try {
    const { data } = await apiClient.get('/api/auth/me');
    return data.data;
  } catch (err) {
    throw normaliseError(err);
  }
}

// ── Error normaliser ──────────────────────────────────────────────────────

function normaliseError(err) {
  if (err.response) {
    const body = err.response.data;
    // Pick the most useful error message available
    const msg =
      body?.error ??
      body?.errors?.[0]?.msg ??
      body?.message ??
      `Server error (${err.response.status})`;
    const error = new Error(msg);
    error.status = err.response.status;
    error.data = body;
    return error;
  }
  if (err.request) {
    const error = new Error('Backend is unreachable. Make sure the server is running.');
    error.status = 0;
    error.isNetworkError = true;
    return error;
  }
  return err;
}
