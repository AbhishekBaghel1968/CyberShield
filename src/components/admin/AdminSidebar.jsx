/**
 * CyberShield Phase 5.4 — Admin Collapsible Sidebar
 *
 * Implements modern collapsible navigation supporting:
 *  - Responsive desktop collapse/expand toggle
 *  - Mobile off-canvas drawer with backdrop overlay
 *  - 6 navigation sections: Overview, Users, Scans, Analytics, Locations, Settings
 *  - Visual badges for future feature previews
 *  - Admin profile footer and direct Sign Out action
 */

import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  LayoutDashboard,
  Users,
  ScanSearch,
  TrendingUp,
  MapPin,
  FileWarning,
  Settings,
  LogOut,
  X,
  ChevronLeft,
  ChevronRight,
  Shield,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAdminTheme } from './AdminThemeContext';

export const ADMIN_NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users Management', icon: Users },
  { id: 'scans', label: 'Scan History', icon: ScanSearch },
  { id: 'analytics', label: 'Analytics', icon: TrendingUp },
  {
    id: 'locations',
    label: 'Scan Locations',
    icon: MapPin,
  },
  {
    id: 'incidents',
    label: 'Fraud Reports',
    icon: FileWarning,
  },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function AdminSidebar({
  activeTab,
  onSelectTab,
  sidebarOpen,
  onCloseSidebar,
  collapsed,
  onToggleCollapse,
}) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme, border, bgSecondary, textPrimary, textMuted } = useAdminTheme();

  const initial = user?.name ? user.name.charAt(0).toUpperCase() : 'A';

  return (
    <>
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={onCloseSidebar}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 left-0 z-50 flex h-full flex-col border-r ${border} ${bgSecondary} transition-all duration-300 lg:static lg:z-auto ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'w-20' : 'w-64'}`}
      >
        {/* Brand Header */}
        <div className={`flex items-center justify-between border-b ${border} px-4 py-4 min-h-[65px]`}>
          <Link
            to="/"
            className="flex items-center gap-2.5 overflow-hidden focus:outline-none"
            title="CyberShield Digital Safety Platform"
          >
            <div
              className={`rounded-xl p-2 shrink-0 ${
                isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-blue-600/10 text-blue-600'
              }`}
            >
              <ShieldCheck size={22} />
            </div>

            {!collapsed && (
              <div className="min-w-0 transition-opacity">
                <div className="flex items-center gap-1.5">
                  <span className={`font-bold text-sm tracking-wide ${textPrimary}`}>
                    Cyber<span className={isDark ? 'text-emerald-400' : 'text-blue-600'}>Shield</span>
                  </span>
                  <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30">
                    Admin
                  </span>
                </div>
                <p className={`text-[10px] font-medium leading-none mt-0.5 ${textMuted}`}>
                  Command Console
                </p>
              </div>
            )}
          </Link>

          {/* Mobile close button */}
          <button
            type="button"
            onClick={onCloseSidebar}
            aria-label="Close sidebar"
            className="p-1 rounded-lg text-slate-400 hover:text-white lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation List */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5 scrollbar-none" aria-label="Admin Sections">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                id={`admin-nav-${item.id}`}
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseSidebar();
                }}
                title={collapsed ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all group ${
                  isActive
                    ? isDark
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.15)]'
                      : 'bg-blue-600 text-white shadow-sm'
                    : isDark
                    ? 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                } ${collapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon
                  size={18}
                  className={`shrink-0 transition-transform group-hover:scale-110 ${
                    isActive
                      ? isDark
                        ? 'text-emerald-400'
                        : 'text-white'
                      : isDark
                      ? 'text-slate-400 group-hover:text-emerald-400'
                      : 'text-slate-500 group-hover:text-blue-600'
                  }`}
                />

                {!collapsed && (
                  <div className="flex-1 flex items-center justify-between min-w-0">
                    <span className="truncate">{item.label}</span>
                    {item.badge && (
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 ${
                          isDark
                            ? 'bg-amber-400/10 text-amber-300 border-amber-400/20'
                            : 'bg-blue-100 text-blue-700 border-blue-200'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Actions: Profile & Sign Out */}
        <div className={`border-t ${border} p-3 space-y-2`}>
          {/* Admin User Info */}
          {!collapsed ? (
            <div className={`p-2.5 rounded-xl border ${border} bg-black/10 flex items-center justify-between gap-2.5`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`h-8 w-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                    isDark ? 'bg-emerald-500/20 text-emerald-400' : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {initial}
                </div>
                <div className="min-w-0">
                  <p className={`text-xs font-semibold truncate ${textPrimary}`}>
                    {user?.name || 'Administrator'}
                  </p>
                  <p className={`text-[10px] font-mono truncate ${textMuted}`}>
                    {user?.email}
                  </p>
                </div>
              </div>

              {/* Theme toggle in sidebar */}
              <button
                type="button"
                onClick={toggleTheme}
                title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white transition"
              >
                {isDark ? <Sun size={14} /> : <Moon size={14} />}
              </button>
            </div>
          ) : (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={toggleTheme}
                title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                className="p-2 rounded-xl text-slate-400 hover:text-white transition"
              >
                {isDark ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            </div>
          )}

          {/* Desktop Collapse Toggle */}
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`hidden lg:flex w-full items-center justify-center gap-2 py-1.5 rounded-lg text-[11px] font-medium transition ${
              isDark ? 'text-slate-400 hover:bg-white/5 hover:text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
            }`}
          >
            {collapsed ? <ChevronRight size={14} /> : (
              <>
                <ChevronLeft size={14} />
                <span>Collapse Menu</span>
              </>
            )}
          </button>

          {/* Sign Out Button */}
          <button
            type="button"
            id="admin-sidebar-logout"
            onClick={logout}
            title="Sign Out"
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/10 transition ${
              collapsed ? 'justify-center px-2' : ''
            }`}
          >
            <LogOut size={15} className="shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>
    </>
  );
}

