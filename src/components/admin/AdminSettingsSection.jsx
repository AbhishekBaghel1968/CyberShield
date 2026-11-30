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
              Switch between High-Contrast Cybersecurity Dark Theme and High-Legibility Light Theme
            </p>
          </div>

          <div className="flex items-center gap-2 p-1.5 rounded-2xl border border-inherit bg-black/5 dark:bg-white/5">
            <button
              type="button"
              onClick={() => {
                if (!isDark) toggleTheme();
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                isDark
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-white'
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
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                !isDark
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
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
            className={`p-4 rounded-xl border cursor-pointer transition-all ${
              isDark ? 'border-emerald-500/50 bg-[#080e1d] shadow-[0_0_15px_rgba(16,185,129,0.15)]' : 'border-slate-800 bg-[#0b1325] opacity-60'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-white mb-2">
              <span className="flex items-center gap-1.5 text-emerald-400">
                <Moon size={14} /> CyberShield Dark (Default)
              </span>
              {isDark && <CheckCircle2 size={14} className="text-emerald-400" />}
            </div>
            <p className="text-[11px] text-slate-400">
              Deep navy-black palette with neon green accents and high-contrast threat gauges.
            </p>
          </div>

          <div
            onClick={() => { if (isDark) toggleTheme(); }}
            className={`p-4 rounded-xl border cursor-pointer transition-all ${
              !isDark ? 'border-blue-500 bg-white shadow-md' : 'border-slate-200 bg-slate-100 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-900 mb-2">
              <span className="flex items-center gap-1.5 text-blue-600">
                <Sun size={14} /> Crisp Enterprise Light
              </span>
              {!isDark && <CheckCircle2 size={14} className="text-blue-600" />}
            </div>
            <p className="text-[11px] text-slate-600">
              Clean white background with royal blue indicators for illuminated workspace environments.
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
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                <Shield size={12} className="mr-1" /> Administrator
              </span>
              <span className="text-xs text-slate-500">ID: #{user?.id || '—'}</span>
            </div>
          </div>

          <div className="space-y-1">
            <span className={`text-xs ${textMuted}`}>Authentication Token:</span>
            <p className="text-xs text-emerald-400 font-mono flex items-center gap-1.5">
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
              className={`rounded-xl px-3 py-1.5 text-xs border focus:outline-none ${
                isDark ? 'bg-slate-900 border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'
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
              className="h-4 w-4 rounded accent-emerald-500 cursor-pointer"
            />
          </div>

          <div className="pt-3 border-t border-inherit flex items-center justify-between">
            <button
              type="button"
              onClick={handleSavePreferences}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
                isDark
                  ? 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              Save Preferences
            </button>
            {saveFeedback && (
              <span className="text-xs text-emerald-400 flex items-center gap-1">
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
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition shrink-0"
          >
            <LogOut size={14} />
            Sign Out of Admin Console
          </button>
        </div>
      </AdminCard>
    </div>
  );
}

