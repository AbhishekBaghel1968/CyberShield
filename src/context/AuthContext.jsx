/**
 * CyberShield — AuthContext
 *
 * Provides authentication and one-time application-level location consent state
 * across the React tree via HttpOnly cookie sessions.
 */

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  login as apiLogin,
  logout as apiLogout,
  register as apiRegister,
  getMe,
  updateLocationConsent as apiUpdateLocationConsent,
} from '../services/auth';
import {
  hasUserAppConsent,
  persistUserAppConsent,
  setPendingRegistrationConsent,
  consumePendingRegistrationConsent,
} from '../services/locationService';

const AuthContext = createContext(null);

function enrichUserWithConsent(userData) {
  if (!userData) return null;
  const resolvedConsent = Boolean(userData.locationConsent) || hasUserAppConsent(userData);
  if (resolvedConsent && userData.id) {
    persistUserAppConsent(userData.id, true);
  }
  return {
    ...userData,
    locationConsent: resolvedConsent,
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [serverOffline, setServerOffline] = useState(false);

  const checkSession = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMe();
      setUser(enrichUserWithConsent(data));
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

  async function login(email, password) {
    const data = await apiLogin(email, password);
    const hadPendingConsent = consumePendingRegistrationConsent(email);
    let finalData = { ...data };

    if (hadPendingConsent && !finalData.locationConsent) {
      try {
        const synced = await apiUpdateLocationConsent(true);
        finalData.locationConsent = Boolean(synced?.locationConsent ?? true);
        finalData.locationConsentAt = synced?.locationConsentAt ?? new Date().toISOString();
      } catch {
        finalData.locationConsent = true;
      }
    }

    const enriched = enrichUserWithConsent(finalData);
    setUser(enriched);
    return enriched;
  }

  async function logout() {
    await apiLogout();
    setUser(null);
  }

  async function register(name, email, password, locationConsent = false) {
    if (locationConsent) {
      setPendingRegistrationConsent(email, true);
    }
    return apiRegister(name, email, password, Boolean(locationConsent));
  }

  async function saveLocationConsent(granted) {
    const nextGranted = Boolean(granted);
    const res = await apiUpdateLocationConsent(nextGranted);
    setUser((prev) => {
      if (!prev) return prev;
      if (prev.id) {
        persistUserAppConsent(prev.id, nextGranted);
      }
      return {
        ...prev,
        locationConsent: nextGranted,
        locationConsentAt: res?.locationConsentAt ?? (nextGranted ? new Date().toISOString() : null),
      };
    });
    return res;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        serverOffline,
        checkSession,
        login,
        logout,
        register,
        saveLocationConsent,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an <AuthProvider>');
  }
  return ctx;
}
