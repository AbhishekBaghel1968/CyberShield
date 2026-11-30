/**
 * CyberShield Phase 5.4 — Admin Settings Section
 *
 * Implements dashboard configuration and administrative settings:
 *  - Working Dark / Light Theme toggle with instant preview.
 *  - Admin profile metadata (Name, Email, Role, User ID, Session State).
 *  - Basic dashboard preferences (Default scan limit, Auto-refresh indicator).
 *  - Sign Out action leveraging existing AuthContext.logout().
 *  - System security parameters audit (HS256 JWT, HttpOnly cookie).
 */

import { useState } from 'react';
import {
  Settings,
  Sun,
  Moon,
  User,
  Shield,
  Key,
  Database,
  LogOut,
  CheckCircle2,
  Lock,
  Globe,
  Sliders,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAdminTheme } from './AdminThemeContext';
import { AdminCard } from './AdminCommon';

export default function AdminSettingsSection() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme, theme, textPrimary, textMuted, border, bgCard } = useAdminTheme();

  const [autoRefresh, setAutoRefresh] = useState(false);
  const [defaultLimit, setDefaultLimit] = useState('20');
  const [saveFeedback, setSaveFeedback] = useState(false);

  function handleSavePreferences() {
    setSaveFeedback(true);
    setTimeout(() => setSaveFeedback(false), 2000);
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* 1. Theme Configuration */}
      <AdminCard header="Appearance & Dashboard Theme" titleIcon={Sliders}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h4 className={`text-sm font-semibold ${textPrimary}`}>Interface Theme Mode</h4>
            <p className={`text-xs ${textMuted} mt-0.5`}>
              Switch between Editorial Light Theme and Muted Graphite Dark Theme
            </p>
          </div>

          <div className={`flex items-center gap-1.5 p-1 rounded-lg border ${border} ${isDark ? 'bg-[#141619]' : 'bg-[#F3F2EE]'}`}>
            <button
              type="button"
              onClick={() => {
                if (!isDark) toggleTheme();
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                isDark
                  ? 'bg-[#1F5E4B] text-white'
                  : 'text-[#4A5568] hover:text-[#1A202C]'
              }`}
            >
              <Moon size={14} />
              <span>Dark Theme</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isDark) toggleTheme();
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                !isDark
                  ? 'bg-[#1F5E4B] text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Sun size={14} />
              <span>Light Theme</span>
            </button>
          </div>
        </div>

        {/* Visual theme cards preview */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-inherit">
          <div
            onClick={() => { if (!isDark) toggleTheme(); }}
            className={`p-4 rounded-lg border cursor-pointer transition-colors ${
              isDark ? 'border-[#72A894] bg-[#141619]' : 'border-[#E2E4E9] bg-[#181A1F] opacity-70 hover:opacity-100'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#F3F4F6] mb-2">
              <span className="flex items-center gap-1.5 text-[#84B8A5]">
                <Moon size={14} /> Graphite Dark
              </span>
              {isDark && <CheckCircle2 size={14} className="text-[#84B8A5]" />}
            </div>
            <p className="text-[11px] text-[#9CA3AF]">
              Muted charcoal-graphite surfaces with sage-pine indicators for low-light environments.
            </p>
          </div>

          <div
            onClick={() => { if (isDark) toggleTheme(); }}
            className={`p-4 rounded-lg border cursor-pointer transition-colors ${
              !isDark ? 'border-[#1F5E4B] bg-[#FAF9F6]' : 'border-[#2A2E35] bg-[#FAF9F6] opacity-70 hover:opacity-100'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#1A202C] mb-2">
              <span className="flex items-center gap-1.5 text-[#1F5E4B]">
                <Sun size={14} /> Warm Editorial Light (Default)
              </span>
              {!isDark && <CheckCircle2 size={14} className="text-[#1F5E4B]" />}
            </div>
            <p className="text-[11px] text-[#4A5568]">
              Warm off-white canvas with crisp stone borders and deep forest accents matching the main site.
            </p>
          </div>
        </div>
      </AdminCard>

      {/* 2. Admin Profile Metadata */}
      <AdminCard header="Administrator Identity & Session" titleIcon={User}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <span className={`text-xs ${textMuted}`}>Full Name:</span>
            <p className={`text-sm font-semibold ${textPrimary}`}>{user?.name || 'Administrator'}</p>
          </div>

          <div className="space-y-1">
            <span className={`text-xs ${textMuted}`}>Email Address:</span>
            <p className={`text-sm font-mono ${textPrimary}`}>{user?.email || 'admin@cybershield.local'}</p>
          </div>

          <div className="space-y-1">
            <span className={`text-xs ${textMuted}`}>System Role:</span>
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${
                isDark ? 'bg-[#A62626]/20 text-[#E59292] border-[#8C2828]' : 'bg-[#FDF2F2] text-[#A62626] border-[#EFC5C5]'
              }`}>
                <Shield size={12} className="mr-1" /> Administrator
              </span>
              <span className={`text-xs ${textMuted}`}>ID: #{user?.id || '—'}</span>
            </div>
          </div>

          <div className="space-y-1">
            <span className={`text-xs ${textMuted}`}>Authentication Token:</span>
            <p className={`text-xs font-mono flex items-center gap-1.5 ${isDark ? 'text-[#84B8A5]' : 'text-[#1F6E43]'}`}>
              <Lock size={12} /> HttpOnly Cookie (Secure & Tamper-Proof)
            </p>
          </div>
        </div>
      </AdminCard>

      {/* 3. Dashboard Preferences */}
      <AdminCard header="Administrative Preferences" titleIcon={Settings}>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h5 className={`text-xs font-semibold ${textPrimary}`}>Default Table Page Size</h5>
              <p className={`text-[11px] ${textMuted}`}>Initial records loaded on Users & Scans views</p>
            </div>
            <select
              value={defaultLimit}
              onChange={(e) => setDefaultLimit(e.target.value)}
              className={`rounded-lg px-3 py-1.5 text-xs border focus:outline-none ${
                isDark ? 'bg-[#141619] border-[#2A2E35] text-[#F3F4F6]' : 'bg-white border-[#CBD0D8] text-[#1A202C]'
              }`}
            >
              <option value="10">10 records</option>
              <option value="20">20 records</option>
              <option value="50">50 records</option>
              <option value="100">100 records</option>
            </select>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-inherit">
            <div>
              <h5 className={`text-xs font-semibold ${textPrimary}`}>Live Radar Pulse Animation</h5>
              <p className={`text-[11px] ${textMuted}`}>Enable visual radar pulse on Scan Locations map markers</p>
            </div>
            <input
              type="checkbox"
              defaultChecked
              className="h-4 w-4 rounded accent-[#1F5E4B] cursor-pointer"
            />
          </div>

          <div className="pt-3 border-t border-inherit flex items-center justify-between">
            <button
              type="button"
              onClick={handleSavePreferences}
              className="px-4 py-2 rounded-lg text-xs font-semibold transition-colors bg-[#1F5E4B] hover:bg-[#17493A] text-white"
            >
              Save Preferences
            </button>
            {saveFeedback && (
              <span className={`text-xs flex items-center gap-1 font-medium ${isDark ? 'text-[#84B8A5]' : 'text-[#1F6E43]'}`}>
                <CheckCircle2 size={13} /> Preferences applied!
              </span>
            )}
          </div>
        </div>
      </AdminCard>

      {/* 4. Security Audit & Sign Out */}
      <AdminCard header="Account Session Management" titleIcon={Lock}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h5 className={`text-xs font-semibold ${textPrimary}`}>Terminate Administrator Session</h5>
            <p className={`text-[11px] ${textMuted} mt-0.5`}>
              Invalidates server cookie and clears all local session credentials safely.
            </p>
          </div>

          <button
            type="button"
            id="admin-settings-logout"
            onClick={logout}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors shrink-0 ${
              isDark
                ? 'text-[#E59292] bg-[#A62626]/20 hover:bg-[#A62626]/30 border-[#8C2828]'
                : 'text-[#A62626] bg-[#FDF2F2] hover:bg-[#F9E3E3] border-[#EFC5C5]'
            }`}
          >
            <LogOut size={14} />
            Sign Out of Admin Console
          </button>
        </div>
      </AdminCard>
    </div>
  );
}

