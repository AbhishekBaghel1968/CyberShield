/**
 * CyberShield Phase 4 — AuthContext
 *
 * Provides authentication state to the entire React tree.
 * Restores session from the HttpOnly cookie on mount via GET /api/auth/me.
 *
 * Values exposed via useAuth():
 *   user     — { id, name, email, role, createdAt } | null
 *   loading  — true while the initial session check is in flight
 *   login(email, password)          — resolves with user, sets user state
 *   logout()                        — clears server cookie, sets user → null
 *   register(name, email, password) — resolves with user data (no auto-login)
 */

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  login as apiLogin,
  logout as apiLogout,
  register as apiRegister,
  getMe,
} from '../services/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // loading stays true until the initial /me check completes —
  // prevents flash-of-unauthenticated-content on protected routes.
  const [loading, setLoading] = useState(true);
  const [serverOffline, setServerOffline] = useState(false);

  // Restore session from HttpOnly cookie
  const checkSession = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMe();
      setUser(data);
      setServerOffline(false);
    } catch (err) {
      if (err.isNetworkError || !err.status) {
        setServerOffline(true);
      } else {
        setUser(null);
        setServerOffline(false);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  /**
   * Login and store the authenticated user in state.
   * The server sets the HttpOnly cookie in its response headers.
   */
  async function login(email, password) {
    const data = await apiLogin(email, password);
    setUser(data);
    return data;
  }

  /**
   * Logout: clears server cookie, resets local user state.
   */
  async function logout() {
    await apiLogout();
    setUser(null);
  }

  /**
   * Register a new account.
   * Does NOT auto-login — caller should redirect to /login.
   */
  async function register(name, email, password) {
    return apiRegister(name, email, password);
  }

  return (
    <AuthContext.Provider value={{ user, loading, serverOffline, checkSession, login, logout, register }}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Hook to consume AuthContext.
 * @throws if used outside of <AuthProvider>
 */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an <AuthProvider>');
  }
  return ctx;
}
