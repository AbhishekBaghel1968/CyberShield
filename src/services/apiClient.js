/**
 * CyberShield Phase 4 — Shared Axios Client
 *
 * Single axios instance used by both api.js (scan/health calls)
 * and auth.js (register/login/logout/me calls).
 *
 * withCredentials: true is REQUIRED for HttpOnly cookie auth to work
 * when the frontend (port 5173) and backend (port 5000) are on different
 * ports. Both are on localhost so same-site rules are satisfied.
 */

import axios from 'axios';

const envBaseUrl = import.meta.env.VITE_API_BASE_URL;
const isViteStandaloneDev =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  window.location?.port === '5173';
const BASE_URL =
  envBaseUrl !== undefined && envBaseUrl !== null && envBaseUrl !== ''
    ? envBaseUrl
    : isViteStandaloneDev
      ? 'http://localhost:5000'
      : '';

const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true, // Send HttpOnly cookie with every request
});

export default apiClient;
