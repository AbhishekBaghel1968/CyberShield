/**
 * CyberShield Phase 5.4 — Admin Theme Context
 *
 * Manages Dark/Light theme mode specifically for the Admin Dashboard.
 *
 * Themes:
 *  - Dark: Navy/black background, neon green accents, white text, subtle borders.
 *  - Light: White/light-slate background, blue accents, grey borders, dark text.
 *
 * Persists user preference to localStorage ('cybershield_admin_theme').
 */

import { createContext, useContext, useState, useEffect } from 'react';

const AdminThemeContext = createContext(null);

const STORAGE_KEY = 'cybershield_admin_theme';

export function AdminThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore localStorage errors (e.g. private browsing)
    }
    return 'dark'; // Default to dark theme for cybersecurity dashboard
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  function toggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }

  const isDark = theme === 'dark';

  // Computed theme styles for convenient component consumption
  const themeStyles = {
    theme,
    isDark,
    toggleTheme,
    // Root container background
    bgRoot: isDark ? 'bg-[#060b16]' : 'bg-[#f8fafc]',
    // Card background
    bgCard: isDark ? 'bg-[#0c1527]' : 'bg-white',
    // Secondary container background (sidebar, headers)
    bgSecondary: isDark ? 'bg-[#09101f]' : 'bg-white',
    // Subtle border color
    border: isDark ? 'border-white/10' : 'border-slate-200',
    borderSubtle: isDark ? 'border-white/5' : 'border-slate-100',
    // Text colors
    textPrimary: isDark ? 'text-white' : 'text-slate-900',
    textSecondary: isDark ? 'text-slate-300' : 'text-slate-600',
    textMuted: isDark ? 'text-slate-400' : 'text-slate-500',
    // Accents
    accentText: isDark ? 'text-emerald-400' : 'text-blue-600',
    accentBg: isDark ? 'bg-emerald-500/10' : 'bg-blue-50',
    accentBorder: isDark ? 'border-emerald-500/30' : 'border-blue-200',
    accentGlow: isDark ? 'shadow-[0_0_20px_rgba(16,185,129,0.2)]' : 'shadow-md',
    // Chart palette
    chartColors: {
      primary: isDark ? '#10b981' : '#2563eb',
      secondary: isDark ? '#06b6d4' : '#0284c7',
      tertiary: isDark ? '#8b5cf6' : '#6366f1',
      warning: '#f59e0b',
      danger: '#ef4444',
      grid: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
      tooltipBg: isDark ? '#0c1527' : '#ffffff',
      tooltipBorder: isDark ? 'rgba(255, 255, 255, 0.15)' : '#e2e8f0',
      tooltipText: isDark ? '#ffffff' : '#0f172a',
    },
  };

  return (
    <AdminThemeContext.Provider value={themeStyles}>
      {children}
    </AdminThemeContext.Provider>
  );
}

export function useAdminTheme() {
  const ctx = useContext(AdminThemeContext);
  if (!ctx) {
    throw new Error('useAdminTheme must be used within an <AdminThemeProvider>');
  }
  return ctx;
}

