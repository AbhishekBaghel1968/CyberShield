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
          className="fixed inset-0 z-40 bg-black/45 lg:hidden transition-opacity"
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
              className={`rounded-lg border p-2 shrink-0 ${
                isDark ? 'border-[#2F6E59] bg-[#1F5E4B]/20 text-[#84B8A5]' : 'border-[#C5DDD5] bg-[#ECF4F1] text-[#1F5E4B]'
              }`}
            >
              <ShieldCheck size={20} />
            </div>

            {!collapsed && (
              <div className="min-w-0 transition-opacity">
                <div className="flex items-center gap-1.5">
                  <span className={`font-bold text-sm tracking-tight ${textPrimary}`}>
                    Cyber<span className={isDark ? 'text-[#84B8A5]' : 'text-[#1F5E4B]'}>Shield</span>
                  </span>
                  <span className={`text-[10px] font-bold uppercase px-1.5 py-0.2 rounded border ${
                    isDark ? 'bg-[#A62626]/20 text-[#E59292] border-[#8C2828]' : 'bg-[#FDF2F2] text-[#A62626] border-[#EFC5C5]'
                  }`}>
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
            className={`p-1 rounded-md lg:hidden ${textMuted}`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation List */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1 scrollbar-none" aria-label="Admin Sections">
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
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-semibold transition-colors group ${
                  isActive
                    ? isDark
                      ? 'bg-[#1F5E4B]/25 text-[#84B8A5] border border-[#2F6E59]'
                      : 'bg-[#1F5E4B] text-white'
                    : isDark
                    ? 'text-[#9CA3AF] hover:bg-[#22262C] hover:text-[#F3F4F6]'
                    : 'text-[#4A5568] hover:bg-white hover:text-[#1A202C]'
                } ${collapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon
                  size={17}
                  className={`shrink-0 ${
                    isActive
                      ? isDark
                        ? 'text-[#84B8A5]'
                        : 'text-white'
                      : isDark
                      ? 'text-[#9CA3AF] group-hover:text-[#F3F4F6]'
                      : 'text-[#6B7280] group-hover:text-[#1F5E4B]'
                  }`}
                />

                {!collapsed && (
                  <div className="flex-1 flex items-center justify-between min-w-0">
                    <span className="truncate">{item.label}</span>
                    {item.badge && (
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                          isDark
                            ? 'bg-[#9A5B13]/20 text-[#E0AF6F] border-[#8A5415]'
                            : 'bg-[#EEF3F9] text-[#2B4C7E] border-[#C8D7EA]'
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
            <div className={`p-2.5 rounded-lg border ${border} ${isDark ? 'bg-[#1B1E23]' : 'bg-white'} flex items-center justify-between gap-2.5`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`h-8 w-8 rounded-md border flex items-center justify-center font-bold text-xs shrink-0 ${
                    isDark ? 'border-[#2F6E59] bg-[#1F5E4B]/20 text-[#84B8A5]' : 'border-[#C5DDD5] bg-[#ECF4F1] text-[#1F5E4B]'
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
                className={`p-1.5 rounded-md ${textMuted} hover:${textPrimary} transition-colors`}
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
                className={`p-2 rounded-lg ${textMuted} transition-colors`}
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
            className={`hidden lg:flex w-full items-center justify-center gap-2 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
              isDark ? 'text-[#9CA3AF] hover:bg-[#22262C] hover:text-[#F3F4F6]' : 'text-[#4A5568] hover:bg-white hover:text-[#1A202C]'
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
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              isDark ? 'text-[#E59292] hover:bg-[#A62626]/15' : 'text-[#A62626] hover:bg-[#FDF2F2]'
            } ${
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

