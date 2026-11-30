/**
 * CyberShield — Auth Service (Frontend)
 *
 * All auth API calls use the shared apiClient (withCredentials: true)
 * so HttpOnly JWT cookies are sent automatically.
 */

import apiClient from './apiClient';

/**
 * Register a new user account with optional one-time application-level location consent.
 * @param {string} name
 * @param {string} email
 * @param {string} password
 * @param {boolean} [locationConsent=false]
 */
export async function register(name, email, password, locationConsent = false) {
  try {
    const { data } = await apiClient.post('/api/auth/register', {
      name,
      email,
      password,
      locationConsent: Boolean(locationConsent),
    });
    return data.data;
  } catch (err) {
    throw normaliseError(err);
  }
}

/**
 * Authenticate and receive HttpOnly JWT cookie.
 */
export async function login(email, password) {
  try {
    const { data } = await apiClient.post('/api/auth/login', { email, password });
    return data.data;
  } catch (err) {
    throw normaliseError(err);
  }
}

/**
 * Clears the HttpOnly cookie server-side.
 */
export async function logout() {
  try {
    await apiClient.post('/api/auth/logout');
  } catch {
    // Logout is best-effort — ignore network errors
  }
}

/**
 * Restore session from existing HttpOnly cookie.
 */
export async function getMe() {
  try {
    const { data } = await apiClient.get('/api/auth/me');
    return data.data;
  } catch (err) {
    throw normaliseError(err);
  }
}

/**
 * Persist or revoke one-time application-level GPS location consent on backend.
 */
export async function updateLocationConsent(locationConsent) {
  try {
    const { data } = await apiClient.post('/api/auth/consent', {
      locationConsent: Boolean(locationConsent),
    });
    return data.data;
  } catch (err) {
    throw normaliseError(err);
  }
}

function normaliseError(err) {
  if (err.response) {
    const body = err.response.data;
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
