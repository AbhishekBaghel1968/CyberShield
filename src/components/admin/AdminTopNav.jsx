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
      className={`sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b ${border} ${isDark ? 'bg-[#1B1E23]' : 'bg-white'} px-4 lg:px-8 transition-colors`}
    >
      {/* Left side: Hamburger button + Section Title */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open mobile navigation"
          className={`p-2 rounded-lg ${textMuted} hover:${textPrimary} lg:hidden border ${border}`}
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
                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                  isDark
                    ? 'bg-[#9A5B13]/20 text-[#E0AF6F] border-[#8A5415]'
                    : 'bg-[#EEF3F9] text-[#2B4C7E] border-[#C8D7EA]'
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
            title="Backend API and MongoDB database connection operational"
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold border ${
              isDark
                ? 'bg-[#1F5E4B]/20 text-[#84B8A5] border-[#2F6E59]'
                : 'bg-[#EEF7F1] text-[#1F6E43] border-[#C6E2D1]'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${isDark ? 'bg-[#84B8A5]' : 'bg-[#1F6E43]'}`} />
            <span>API & DB Online</span>
          </div>
        )}

        {healthStatus === 'db_outage' && (
          <div
            title="Backend API is running, but database connection is unavailable"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#FDF6EC] text-[#9A5B13] border border-[#EED7B4]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#9A5B13]" />
            <span>DB Outage</span>
          </div>
        )}

        {healthStatus === 'offline' && (
          <div
            title="Backend Express API unreachable"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#FDF2F2] text-[#A62626] border border-[#EFC5C5]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#A62626]" />
            <span>API Offline</span>
          </div>
        )}

        {/* Global Refresh */}
        {onRefresh && (
          <button
            type="button"
            onClick={handleRefreshClick}
            title="Refresh dashboard data and verify API health"
            className={`p-2 rounded-lg border ${border} transition-colors ${
              isDark
                ? 'text-[#CBD5E1] hover:text-white hover:bg-[#22262C]'
                : 'text-[#4A5568] hover:text-[#1A202C] hover:bg-[#F3F2EE]'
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
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${border} transition-colors ${
            isDark
              ? 'text-[#CBD5E1] hover:text-white hover:bg-[#22262C]'
              : 'text-[#4A5568] hover:text-[#1A202C] hover:bg-[#F3F2EE]'
          }`}
        >
          {isDark ? (
            <>
              <Sun size={14} className="text-[#E0AF6F]" />
              <span className="hidden md:inline">Light</span>
            </>
          ) : (
            <>
              <Moon size={14} className="text-[#1F5E4B]" />
              <span className="hidden md:inline">Dark</span>
            </>
          )}
        </button>

        {/* Admin Badge Pill */}
        <div className={`flex items-center gap-2 pl-2 border-l ${border}`}>
          <div
            className={`h-8 w-8 rounded-md flex items-center justify-center font-bold text-xs shrink-0 border ${
              isDark
                ? 'bg-[#1F5E4B]/20 text-[#84B8A5] border-[#2F6E59]'
                : 'bg-[#ECF4F1] text-[#1F5E4B] border-[#C5DDD5]'
            }`}
          >
            {initial}
          </div>
          <div className="hidden lg:block text-left">
            <p className={`text-xs font-semibold leading-tight ${textPrimary}`}>
              {user?.name || 'Admin'}
            </p>
            <p className={`text-[10px] font-semibold leading-none ${isDark ? 'text-[#E59292]' : 'text-[#A62626]'}`}>
              Super Admin
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}

