/**
 * CyberShield — Admin Theme Context
 *
 * Manages Light/Dark theme mode for the Admin Dashboard.
 * Defaults to cohesive editorial light mode (#FAF9F6 / #FFFFFF / #1F5E4B)
 * with an understated graphite dark mode option (#141619 / #1B1E23 / #72A894).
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
    return 'light';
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

  const themeStyles = {
    theme,
    isDark,
    toggleTheme,
    bgRoot: isDark ? 'bg-[#141619]' : 'bg-[#FAF9F6]',
    bgCard: isDark ? 'bg-[#1B1E23]' : 'bg-white',
    bgSecondary: isDark ? 'bg-[#17191E]' : 'bg-[#F3F2EE]',
    border: isDark ? 'border-[#2A2E35]' : 'border-[#E2E4E9]',
    borderSubtle: isDark ? 'border-[#22262C]' : 'border-[#ECEEF2]',
    textPrimary: isDark ? 'text-[#F3F4F6]' : 'text-[#1A202C]',
    textSecondary: isDark ? 'text-[#CBD5E1]' : 'text-[#4A5568]',
    textMuted: isDark ? 'text-[#9CA3AF]' : 'text-[#6B7280]',
    accentText: isDark ? 'text-[#7BB8A4]' : 'text-[#1F5E4B]',
    accentBg: isDark ? 'bg-[#1F5E4B]/20' : 'bg-[#ECF4F1]',
    accentBorder: isDark ? 'border-[#2F6E59]/50' : 'border-[#C5DDD5]',
    accentGlow: '',
    chartColors: {
      primary: isDark ? '#72A894' : '#1F5E4B',
      secondary: isDark ? '#7B98B8' : '#2B4C7E',
      tertiary: isDark ? '#9B9488' : '#64748B',
      warning: '#B46916',
      danger: '#B33232',
      grid: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(26, 32, 44, 0.07)',
      tooltipBg: isDark ? '#1B1E23' : '#FFFFFF',
      tooltipBorder: isDark ? '#2A2E35' : '#E2E4E9',
      tooltipText: isDark ? '#F3F4F6' : '#1A202C',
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
