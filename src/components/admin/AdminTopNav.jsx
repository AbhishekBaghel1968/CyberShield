/**
 * CyberShield Phase 5.4 — Admin Top Navigation Bar
 *
 * Implements the header bar with:
 *  - Mobile sidebar drawer toggle
 *  - Active section title and breadcrumb
 *  - Live backend health indicator
 *  - Quick Dark/Light theme mode switch
 *  - Administrative account status pill
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Menu,
  Sun,
  Moon,
  RotateCcw,
  Shield,
  Activity,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import apiClient from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { useAdminTheme } from './AdminThemeContext';
import { ADMIN_NAV_ITEMS } from './AdminSidebar';

export default function AdminTopNav({
  activeTab,
  onOpenSidebar,
  onRefresh,
  refreshing = false,
}) {
  const { user } = useAuth();
  const { isDark, toggleTheme, border, bgSecondary, textPrimary, textMuted } = useAdminTheme();

  const [healthStatus, setHealthStatus] = useState('checking'); // 'checking' | 'connected' | 'db_outage' | 'offline'
  const [lastUpdated, setLastUpdated] = useState(() => new Date().toLocaleTimeString());

  const checkHealth = useCallback(async () => {
    try {
      const res = await apiClient.get('/api/health');
      if (res.data?.success) {
        if (res.data?.database === 'connected') {
          setHealthStatus('connected');
        } else {
          setHealthStatus('db_outage');
        }
      } else {
        setHealthStatus('offline');
      }
    } catch {
      setHealthStatus('offline');
    } finally {
      setLastUpdated(new Date().toLocaleTimeString());
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  function handleRefreshClick() {
    checkHealth();
    if (onRefresh) onRefresh();
  }

  const currentItem =
    ADMIN_NAV_ITEMS.find((item) => item.id === activeTab) || ADMIN_NAV_ITEMS[0];

  const initial = user?.name ? user.name.charAt(0).toUpperCase() : 'A';

  return (
    <header
      className={`sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b ${border} ${bgSecondary} px-4 lg:px-8 transition-colors`}
    >
      {/* Left side: Hamburger button + Section Title */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open mobile navigation"
          className="p-2 rounded-xl text-slate-400 hover:text-white lg:hidden border border-inherit"
        >
          <Menu size={18} />
        </button>

        <div>
          <div className="flex items-center gap-2">
            <h1 className={`text-base font-bold tracking-tight ${textPrimary}`}>
              {currentItem.label}
            </h1>
            {currentItem.badge && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  isDark
                    ? 'bg-amber-400/10 text-amber-300 border-amber-400/20'
                    : 'bg-blue-100 text-blue-700 border-blue-200'
                }`}
              >
                {currentItem.badge}
              </span>
            )}
          </div>
          <p className={`hidden sm:block text-[11px] ${textMuted} leading-none mt-0.5`}>
            CyberShield Security Console &bull; Updated {lastUpdated}
          </p>
        </div>
      </div>

      {/* Right side: Health status, Theme Toggle, Profile */}
      <div className="flex items-center gap-2.5">
        {/* Real Dynamic System Online Pill */}
        {healthStatus === 'connected' && (
          <div
            title="Backend API and MySQL database connection operational"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>API & DB Online</span>
          </div>
        )}

        {healthStatus === 'db_outage' && (
          <div
            title="Backend API is running, but database connection is unavailable"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span>DB Outage</span>
          </div>
        )}

        {healthStatus === 'offline' && (
          <div
            title="Backend Express API unreachable on port 5000"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            <span>API Offline</span>
          </div>
        )}

        {/* Global Refresh */}
        {onRefresh && (
          <button
            type="button"
            onClick={handleRefreshClick}
            title="Refresh dashboard data and verify API health"
            className={`p-2 rounded-xl border border-inherit transition ${
              isDark
                ? 'text-slate-300 hover:text-white hover:bg-white/5'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <RotateCcw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
        )}

        {/* Dark / Light Toggle */}
        <button
          type="button"
          id="admin-theme-toggle"
          onClick={toggleTheme}
          title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-inherit transition ${
            isDark
              ? 'text-slate-300 hover:text-white hover:bg-white/5'
              : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          {isDark ? (
            <>
              <Sun size={14} className="text-amber-400" />
              <span className="hidden md:inline">Light</span>
            </>
          ) : (
            <>
              <Moon size={14} className="text-blue-600" />
              <span className="hidden md:inline">Dark</span>
            </>
          )}
        </button>

        {/* Admin Badge Pill */}
        <div className="flex items-center gap-2 pl-1 border-l border-inherit">
          <div
            className={`h-8 w-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
              isDark
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                : 'bg-blue-600 text-white'
            }`}
          >
            {initial}
          </div>
          <div className="hidden lg:block text-left">
            <p className={`text-xs font-semibold leading-tight ${textPrimary}`}>
              {user?.name || 'Admin'}
            </p>
            <p className="text-[10px] text-rose-400 font-semibold leading-none">
              Super Admin
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}

