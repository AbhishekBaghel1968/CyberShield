/**
 * CyberShield — Authenticated User Dashboard
 *
 * Sections:
 *  - overview: Scan counts by type, incident report count, recent activity, quick actions
 *  - scanner: Live five-vector UnifiedScanner (authenticated + mandatory fresh GPS)
 *  - history: Paginated personal scan history with per-scan detail drawer & Scan Location view
 *  - incidents: Optional Fraud Incident Report submission & personal report list
 *      with manual Reported Fraud Location (never auto-copied from device GPS)
 *  - profile: Account overview, location & privacy safeguards
 *  - safety: Cyber Safety Guide & emergency helpline resources
 */

import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  LayoutDashboard,
  ScanSearch,
  History,
  User,
  BookOpen,
  LogOut,
  Menu,
  X,
  Link as LinkIcon,
  MessageSquareText,
  Mail,
  CreditCard,
  ChevronRight,
  ChevronLeft,
  ExternalLink,
  AlertCircle,
  Loader2,
  MapPin,
  FileWarning,
  Eye,
  CheckCircle2,
  Calendar,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getScanHistory,
  getMyIncidents,
  createFraudIncident,
  FRAUD_CATEGORIES,
} from '../services/api';
import UnifiedScanner from '../components/UnifiedScanner';

// ── Scan type config ────────────────────────────────────────────────────────

const SCAN_TYPE_CONFIG = {
  url:   { icon: LinkIcon,           color: 'text-[#1F5E4B]',  bg: 'bg-[#ECF4F1]',  label: 'URL' },
  sms:   { icon: MessageSquareText,  color: 'text-[#2B4C7E]',  bg: 'bg-[#EEF3F9]',  label: 'SMS' },
  email: { icon: Mail,               color: 'text-[#9A5B13]',  bg: 'bg-[#FDF6EC]',  label: 'Email' },
  upi:   { icon: CreditCard,         color: 'text-[#A62626]',  bg: 'bg-[#FDF2F2]',  label: 'UPI' },
};

function scanTypeConfig(type) {
  return SCAN_TYPE_CONFIG[type] ?? {
    icon: ScanSearch,
    color: 'text-[#4A5568]',
    bg: 'bg-[#F3F2EE]',
    label: type ?? 'Unknown',
  };
}

function RiskBadge({ category }) {
  if (!category) return null;
  const lower = category.toLowerCase();
  const cls = lower.includes('high')
    ? 'bg-[#FDF2F2] text-[#A62626] border-[#EFC5C5]'
    : lower.includes('suspicious') || lower.includes('moderate')
    ? 'bg-[#FDF6EC] text-[#9A5B13] border-[#EED7B4]'
    : 'bg-[#EEF7F1] text-[#1F6E43] border-[#C6E2D1]';
  return (
    <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded border ${cls}`}>
      {category}
    </span>
  );
}

// ── Sidebar ─────────────────────────────────────────────────────────────────

const SIDEBAR_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'scanner', label: 'Threat Scanner', icon: ScanSearch },
  { id: 'history', label: 'Scan History', icon: History },
  { id: 'incidents', label: 'Fraud Reports', icon: FileWarning },
  { id: 'profile', label: 'Account & Profile', icon: User },
  { id: 'safety', label: 'Safety Guide', icon: BookOpen },
];

function Sidebar({ active, setActive, sidebarOpen, setSidebarOpen, user, onLogout }) {
  const initial = user?.name?.charAt(0)?.toUpperCase() ?? '?';
  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        className={`fixed top-0 left-0 z-30 flex h-full w-64 flex-col border-r border-[#E2E4E9] bg-white transition-transform duration-300 lg:static lg:translate-x-0 lg:z-auto ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#E2E4E9] px-5 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="rounded-md border border-[#C5DDD5] bg-[#ECF4F1] p-1.5 text-[#1F5E4B]">
              <ShieldCheck size={18} />
            </div>
            <span className="font-bold text-[#1A202C]">
              Cyber<span className="text-[#1F5E4B]">Shield</span>
            </span>
          </Link>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1 text-[#6B7280] hover:text-[#1A202C] lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <div className="border-b border-[#E2E4E9] px-5 py-4 bg-[#FAF9F6]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] text-[#1F5E4B] font-bold text-sm shrink-0">
              {initial}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#1A202C] truncate">{user?.name}</p>
              <p className="text-[11px] text-[#6B7280] truncate">{user?.email}</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Dashboard sections">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => { setActive(item.id); setSidebarOpen(false); }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#ECF4F1] text-[#1F5E4B] font-semibold'
                    : 'text-[#4A5568] hover:bg-[#F3F2EE] hover:text-[#1A202C]'
                }`}
              >
                <Icon size={17} className={isActive ? 'text-[#1F5E4B]' : 'text-[#6B7280]'} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#E2E4E9] px-3 py-4">
          <button
            id="dashboard-logout"
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#4A5568] hover:bg-[#FDF2F2] hover:text-[#A62626] transition-colors"
          >
            <LogOut size={17} />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}

// ── Individual Scan Detail Modal ────────────────────────────────────────────

function ScanDetailModal({ scan, onClose, onReportIncident }) {
  if (!scan) return null;
  const cfg = scanTypeConfig(scan.scanType);
  const Icon = cfg.icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scan-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[#CBD0D8] bg-white p-6 space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`rounded-lg border border-[#E2E4E9] p-2.5 ${cfg.bg} ${cfg.color}`}>
              <Icon size={18} />
            </div>
            <div>
              <h3 id="scan-detail-title" className="text-lg font-bold text-[#1A202C]">
                {cfg.label} Scan Details #{scan.id}
              </h3>
              <p className="text-xs text-[#6B7280]">
                {new Date(scan.createdAt).toLocaleString()}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="rounded-md border border-[#E2E4E9] p-1.5 text-[#6B7280] hover:bg-[#F3F2EE] hover:text-[#1A202C]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] p-3">
            <span className="text-[#6B7280] block">Risk Score</span>
            <span className="text-lg font-bold text-[#1A202C]">{scan.riskScore} / 100</span>
          </div>
          <div className="rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] p-3">
            <span className="text-[#6B7280] block mb-1">Risk Category</span>
            <RiskBadge category={scan.riskCategory} />
          </div>
        </div>

        <div className="rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] p-3 text-xs space-y-1">
          <span className="text-[#6B7280] block font-semibold">Safe Input Summary</span>
          <span className="font-mono text-[#1A202C] break-all">{scan.inputSummary || '—'}</span>
        </div>

        {/* Matched Indicators */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
            Matched Security Indicators ({scan.indicators?.length ?? 0})
          </p>
          {scan.indicators?.length > 0 ? (
            <ul className="space-y-1.5 text-xs">
              {scan.indicators.map((ind, idx) => (
                <li
                  key={ind.id || idx}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] px-3 py-2 text-[#1A202C]"
                >
                  <span>{ind.label || ind.id}</span>
                  <span className="font-mono font-semibold text-[#9A5B13] shrink-0">+{ind.weight ?? 0}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#6B7280]">No heuristic warning indicators matched.</p>
          )}
        </div>

        {/* Own Scan Location */}
        <div className="rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] p-4 text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F5E4B]">
              <MapPin size={14} /> Attached Scan Location (Your Device at Scan Time)
            </span>
            {scan.location?.source && (
              <span className="font-mono text-[10px] rounded border border-[#C5DDD5] bg-white px-2 py-0.5 text-[#1F5E4B]">
                {scan.location.source}
              </span>
            )}
          </div>
          {scan.location ? (
            <div className="grid sm:grid-cols-2 gap-2 pt-1 text-[#4A5568]">
              <div>
                <span className="text-[#6B7280]">Coordinates: </span>
                <span className="font-mono text-[#1A202C]">
                  {scan.location.latitude != null && scan.location.longitude != null
                    ? `${Number(scan.location.latitude).toFixed(5)}, ${Number(scan.location.longitude).toFixed(5)}`
                    : 'Unavailable'}
                </span>
              </div>
              <div>
                <span className="text-[#6B7280]">Accuracy / Place: </span>
                <span className="text-[#1A202C]">
                  {scan.location.accuracyMeters != null
                    ? `±${Math.round(scan.location.accuracyMeters)}m`
                    : [scan.location.city, scan.location.state, scan.location.country]
                        .filter(Boolean)
                        .join(', ') || 'Recorded'}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-[#4A5568]">
              No device location telemetry attached to this scan record.
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#CBD0D8] bg-white px-4 py-2 text-xs font-medium text-[#1A202C] hover:bg-[#F3F2EE]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => onReportIncident(scan.id)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1F5E4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17493A]"
          >
            <FileWarning size={14} /> Report Fraud Incident for This Scan
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Overview section ────────────────────────────────────────────────────────

function Overview({ setActive, scans, scanTotal, summary, incidentTotal, scanLoading, onInspectScan }) {
  const byType = summary?.byType ?? { url: 0, sms: 0, email: 0, upi: 0 };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          { label: 'Total Scans', value: scanLoading ? '…' : scanTotal ?? 0, icon: ScanSearch, color: 'text-[#1F5E4B]', bg: 'bg-[#ECF4F1]' },
          { label: 'URL Scans', value: scanLoading ? '…' : byType.url ?? 0, icon: LinkIcon, color: 'text-[#2B4C7E]', bg: 'bg-[#EEF3F9]' },
          { label: 'SMS Scans', value: scanLoading ? '…' : byType.sms ?? 0, icon: MessageSquareText, color: 'text-[#2B4C7E]', bg: 'bg-[#EEF3F9]' },
          { label: 'Email & UPI', value: scanLoading ? '…' : (byType.email ?? 0) + (byType.upi ?? 0), icon: Mail, color: 'text-[#9A5B13]', bg: 'bg-[#FDF6EC]' },
          { label: 'Fraud Reports', value: incidentTotal ?? 0, icon: FileWarning, color: 'text-[#A62626]', bg: 'bg-[#FDF2F2]' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-lg border border-[#E2E4E9] bg-white p-5">
              <div className={`mb-3 inline-flex rounded-md border border-[#E2E4E9] p-2 ${card.bg} ${card.color}`}>
                <Icon size={18} />
              </div>
              <p className="text-2xl font-bold text-[#1A202C]">{card.value}</p>
              <p className="mt-1 text-xs text-[#6B7280]">{card.label}</p>
            </div>
          );
        })}
      </div>

      {/* Recent Activity */}
      <div className="rounded-lg border border-[#E2E4E9] bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-[#1A202C]">Recent Scans</h3>
          <button
            type="button"
            onClick={() => setActive('history')}
            className="text-xs font-medium text-[#1F5E4B] hover:text-[#17493A] transition-colors flex items-center gap-1"
          >
            View all <ChevronRight size={13} />
          </button>
        </div>

        {scanLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 size={20} className="animate-spin text-[#6B7280]" />
          </div>
        ) : scans.length === 0 ? (
          <div className="py-8 text-center">
            <ScanSearch size={28} className="mx-auto mb-2 text-[#9CA3AF]" />
            <p className="text-sm text-[#4A5568]">No scans yet.</p>
            <button
              type="button"
              onClick={() => setActive('scanner')}
              className="mt-3 text-xs font-semibold text-[#1F5E4B] hover:text-[#17493A] transition-colors"
            >
              Run your first scan →
            </button>
          </div>
        ) : (
          scans.slice(0, 5).map((scan) => {
            const cfg = scanTypeConfig(scan.scanType);
            const Icon = cfg.icon;
            return (
              <div
                key={scan.id}
                className="flex flex-wrap items-center gap-3 py-2.5 border-b border-[#E2E4E9] last:border-0"
              >
                <div className={`rounded-md border border-[#E2E4E9] bg-[#FAF9F6] p-2 ${cfg.color}`}>
                  <Icon size={14} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#1A202C] truncate">
                    {cfg.label} Scan · {scan.inputSummary}
                  </p>
                  <p className="text-[11px] text-[#6B7280] flex items-center gap-2">
                    <span>{new Date(scan.createdAt).toLocaleString()}</span>
                    {scan.location && (
                      <span className="inline-flex items-center gap-1 text-[#1F6E43] font-medium">
                        <MapPin size={10} /> {scan.location.source}
                      </span>
                    )}
                  </p>
                </div>
                <RiskBadge category={scan.riskCategory} />
                <button
                  type="button"
                  onClick={() => onInspectScan(scan)}
                  className="text-xs font-medium text-[#1F5E4B] hover:text-[#17493A] inline-flex items-center gap-1"
                >
                  <Eye size={13} /> Details
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Actions */}
      <div className="rounded-lg border border-[#E2E4E9] bg-white p-6">
        <h3 className="mb-4 font-semibold text-[#1A202C]">Quick Actions</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: 'Run Scanner', icon: ScanSearch, color: 'text-[#1F5E4B]', bg: 'bg-[#ECF4F1]', tab: 'scanner' },
            { label: 'Scan History', icon: History, color: 'text-[#2B4C7E]', bg: 'bg-[#EEF3F9]', tab: 'history' },
            { label: 'Report Fraud Incident', icon: FileWarning, color: 'text-[#A62626]', bg: 'bg-[#FDF2F2]', tab: 'incidents' },
            { label: 'Account Settings', icon: User, color: 'text-[#9A5B13]', bg: 'bg-[#FDF6EC]', tab: 'profile' },
            { label: 'Safety Guide', icon: BookOpen, color: 'text-[#1F6E43]', bg: 'bg-[#EEF7F1]', tab: 'safety' },
          ].map(({ label, icon: Icon, color, bg, tab }) => (
            <button
              key={label}
              type="button"
              onClick={() => setActive(tab)}
              className={`flex flex-col items-center gap-2 rounded-lg border border-[#E2E4E9] ${bg} p-4 transition-colors hover:border-[#CBD0D8]`}
            >
              <Icon size={20} className={color} />
              <span className="text-xs font-semibold text-[#1A202C] text-center">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Scan History section ─────────────────────────────────────────────────────

function ScanHistory({ scans, scanLoading, scanError, pagination, onPageChange, onInspectScan }) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-[#E2E4E9] bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-[#1A202C]">Personal Scan History</h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Showing only scans and device Scan Locations belonging to your account.
            </p>
          </div>
          {pagination && (
            <span className="text-xs text-[#6B7280]">
              {pagination.total} scan{pagination.total !== 1 ? 's' : ''} total
            </span>
          )}
        </div>

        {scanLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 size={24} className="animate-spin text-[#6B7280]" />
          </div>
        ) : scanError ? (
          <div className="flex items-center gap-2.5 rounded-lg border border-[#EFC5C5] bg-[#FDF2F2] px-4 py-3 text-sm text-[#A62626]">
            <AlertCircle size={15} className="shrink-0 text-[#A62626]" />
            <span>{scanError}</span>
          </div>
        ) : scans.length === 0 ? (
          <div className="py-12 text-center">
            <History size={32} className="mx-auto mb-3 text-[#9CA3AF]" />
            <p className="text-[#4A5568]">No scan records found.</p>
            <p className="mt-1 text-xs text-[#6B7280]">Use the Threat Scanner tab to run a scan.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E2E4E9] text-left text-xs text-[#6B7280] uppercase tracking-wider">
                    <th className="pb-3 pr-4">Type</th>
                    <th className="pb-3 pr-4">Summary</th>
                    <th className="pb-3 pr-4">Risk Level</th>
                    <th className="pb-3 pr-4">Score</th>
                    <th className="pb-3 pr-4">Scan Location</th>
                    <th className="pb-3 pr-4">Date</th>
                    <th className="pb-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {scans.map((scan) => {
                    const cfg = scanTypeConfig(scan.scanType);
                    const Icon = cfg.icon;
                    return (
                      <tr key={scan.id} className="border-b border-[#ECEEF2] last:border-0">
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 font-medium ${cfg.color}`}>
                            <Icon size={13} /> {cfg.label}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-[#4A5568] max-w-[180px] truncate">
                          {scan.inputSummary || '—'}
                        </td>
                        <td className="py-3 pr-4">
                          <RiskBadge category={scan.riskCategory} />
                        </td>
                        <td className="py-3 pr-4 font-mono text-sm text-[#1A202C]">
                          {scan.riskScore}
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          {scan.location ? (
                            <span className="inline-flex items-center gap-1 rounded border border-[#C6E2D1] bg-[#EEF7F1] px-2 py-0.5 text-[11px] font-medium text-[#1F6E43]">
                              <MapPin size={10} />
                              {scan.location.source}
                              {scan.location.accuracyMeters != null ? ` (±${Math.round(scan.location.accuracyMeters)}m)` : ''}
                            </span>
                          ) : (
                            <span className="text-[#6B7280]">None</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#6B7280] whitespace-nowrap">
                          {new Date(scan.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onInspectScan(scan)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#CBD0D8] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#1F5E4B] hover:bg-[#F3F2EE]"
                          >
                            <Eye size={12} /> View
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pagination && pagination.totalPages > 1 && (
              <div className="mt-5 flex items-center justify-between border-t border-[#E2E4E9] pt-4">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => onPageChange(pagination.page - 1)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD0D8] bg-white px-3 py-1.5 text-xs text-[#1A202C] transition-colors hover:bg-[#F3F2EE] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={13} /> Previous
                </button>
                <span className="text-xs text-[#6B7280]">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => onPageChange(pagination.page + 1)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD0D8] bg-white px-3 py-1.5 text-xs text-[#1A202C] transition-colors hover:bg-[#F3F2EE] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next <ChevronRight size={13} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── Fraud Incident Reporting Section (Reported Fraud Location) ─────────────

function FraudIncidentsSection({
  scans,
  incidents,
  loading,
  error,
  preselectedScanId,
  onCreated,
}) {
  const [scanId, setScanId] = useState(preselectedScanId || '');
  const [fraudCategory, setFraudCategory] = useState(FRAUD_CATEGORIES[0]);
  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [incidentCity, setIncidentCity] = useState('');
  const [incidentState, setIncidentState] = useState('');
  const [incidentCountry, setIncidentCountry] = useState('India');
  const [transactionRef, setTransactionRef] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (preselectedScanId) {
      setScanId(String(preselectedScanId));
    }
  }, [preselectedScanId]);

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    setSuccessMsg('');

    if (description.trim().length < 10) {
      setFormError('Please provide an incident description of at least 10 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await createFraudIncident({
        scanId: scanId ? Number(scanId) : null,
        incidentCity,
        incidentState,
        incidentCountry,
        incidentDate,
        fraudCategory,
        transactionRef,
        description,
      });
      setIncidentCity('');
      setIncidentState('');
      setTransactionRef('');
      setDescription('');
      setSuccessMsg('Fraud incident report saved. Reported Fraud Location has been tagged as user-reported (unverified).');
      onCreated();
    } catch (err) {
      setFormError(err.message || 'Could not submit fraud incident report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Submission Form */}
      <div className="rounded-lg border border-[#E2E4E9] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E4E9] pb-4">
          <div>
            <h3 className="font-semibold text-[#1A202C]">Submit Fraud Incident Report (Optional)</h3>
            <p className="text-xs text-[#4A5568] mt-1 max-w-2xl">
              Record where an attempted fraud occurred (e.g., merchant city, caller region, or platform origin). This <strong className="text-[#1A202C]">Reported Fraud Location</strong> is manually supplied by you — it is never copied from your device GPS and is always labeled{' '}
              <span className="text-[#9A5B13] font-medium">&ldquo;Reported by user — not independently verified&rdquo;</span>.
            </p>
          </div>
          <span className="rounded border border-[#EED7B4] bg-[#FDF6EC] px-2.5 py-1 text-[11px] font-semibold text-[#9A5B13]">
            Separate from Scan GPS
          </span>
        </div>

        {formError && (
          <div role="alert" className="flex items-center gap-2 rounded-lg border border-[#EFC5C5] bg-[#FDF2F2] px-4 py-3 text-xs text-[#A62626]">
            <AlertCircle size={15} className="shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {successMsg && (
          <div role="status" className="flex items-center gap-2 rounded-lg border border-[#C6E2D1] bg-[#EEF7F1] px-4 py-3 text-xs text-[#1F6E43]">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="inc-category" className="block text-xs font-medium text-[#1A202C] mb-1.5">
                Fraud Category *
              </label>
              <select
                id="inc-category"
                value={fraudCategory}
                onChange={(e) => setFraudCategory(e.target.value)}
                className="w-full rounded-lg border border-[#CBD0D8] bg-white px-3 py-2 text-xs text-[#1A202C] focus:border-[#1F5E4B] focus:outline-none"
              >
                {FRAUD_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inc-date" className="block text-xs font-medium text-[#1A202C] mb-1.5">
                Incident Date *
              </label>
              <input
                id="inc-date"
                type="date"
                required
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="w-full rounded-lg border border-[#CBD0D8] bg-white px-3 py-2 text-xs text-[#1A202C] focus:border-[#1F5E4B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="inc-scan" className="block text-xs font-medium text-[#1A202C] mb-1.5">
                Linked Scan (Optional)
              </label>
              <select
                id="inc-scan"
                value={scanId}
                onChange={(e) => setScanId(e.target.value)}
                className="w-full rounded-lg border border-[#CBD0D8] bg-white px-3 py-2 text-xs text-[#1A202C] focus:border-[#1F5E4B] focus:outline-none"
              >
                <option value="">No linked scan</option>
                {scans.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.id} · {s.scanType.toUpperCase()} ({s.riskScore}/100)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="inc-city" className="block text-xs font-medium text-[#1A202C] mb-1.5">
                Reported Fraud City (Optional)
              </label>
              <input
                id="inc-city"
                type="text"
                value={incidentCity}
                onChange={(e) => setIncidentCity(e.target.value)}
                placeholder="e.g., Mumbai"
                className="w-full rounded-lg border border-[#CBD0D8] bg-white px-3 py-2 text-xs text-[#1A202C] placeholder:text-[#9CA3AF] focus:border-[#1F5E4B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="inc-state" className="block text-xs font-medium text-[#1A202C] mb-1.5">
                Reported Fraud State (Optional)
              </label>
              <input
                id="inc-state"
                type="text"
                value={incidentState}
                onChange={(e) => setIncidentState(e.target.value)}
                placeholder="e.g., Maharashtra"
                className="w-full rounded-lg border border-[#CBD0D8] bg-white px-3 py-2 text-xs text-[#1A202C] placeholder:text-[#9CA3AF] focus:border-[#1F5E4B] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="inc-country" className="block text-xs font-medium text-[#1A202C] mb-1.5">
                Country (Optional)
              </label>
              <input
                id="inc-country"
                type="text"
                value={incidentCountry}
                onChange={(e) => setIncidentCountry(e.target.value)}
                placeholder="India"
                className="w-full rounded-lg border border-[#CBD0D8] bg-white px-3 py-2 text-xs text-[#1A202C] placeholder:text-[#9CA3AF] focus:border-[#1F5E4B] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="inc-ref" className="block text-xs font-medium text-[#1A202C] mb-1.5">
              Non-Sensitive Reference ID / Platform Name (Optional)
            </label>
            <input
              id="inc-ref"
              type="text"
              maxLength={120}
              value={transactionRef}
              onChange={(e) => setTransactionRef(e.target.value)}
              placeholder="e.g., Fake courier SMS link or merchant display name (NEVER enter PIN/OTP/password)"
              className="w-full rounded-lg border border-[#CBD0D8] bg-white px-3 py-2 text-xs text-[#1A202C] placeholder:text-[#9CA3AF] focus:border-[#1F5E4B] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="inc-desc" className="block text-xs font-medium text-[#1A202C] mb-1.5">
              Incident Summary / What Happened * (Min 10 characters)
            </label>
            <textarea
              id="inc-desc"
              rows={3}
              required
              minLength={10}
              maxLength={1500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the deceptive message, fake payment page, or impersonation tactic without sharing secret passwords or OTPs…"
              className="w-full rounded-lg border border-[#CBD0D8] bg-white px-3 py-2 text-xs text-[#1A202C] placeholder:text-[#9CA3AF] focus:border-[#1F5E4B] focus:outline-none resize-y"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1F5E4B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#17493A] disabled:opacity-60 transition-colors"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <FileWarning size={14} />}
            Submit Fraud Incident Report
          </button>
        </form>
      </div>

      {/* My Reported Incidents List */}
      <div className="rounded-lg border border-[#E2E4E9] bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-[#1A202C]">My Reported Fraud Incidents</h3>
          <span className="text-xs text-[#6B7280]">{incidents.length} report(s)</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 size={20} className="animate-spin text-[#6B7280]" />
          </div>
        ) : error ? (
          <div className="rounded-lg border border-[#EFC5C5] bg-[#FDF2F2] px-4 py-3 text-xs text-[#A62626]">
            {error}
          </div>
        ) : incidents.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#6B7280]">
            You have not submitted any fraud incident reports yet.
          </p>
        ) : (
          <div className="space-y-3">
            {incidents.map((inc) => (
              <div
                key={inc.id}
                className="rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] p-4 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#1A202C]">{inc.fraudCategory}</span>
                    <span className="inline-flex items-center gap-1 text-[#6B7280]">
                      <Calendar size={11} />
                      {inc.incidentDate ? String(inc.incidentDate).slice(0, 10) : '—'}
                    </span>
                  </div>
                  <span className="rounded border border-[#EED7B4] bg-[#FDF6EC] px-2.5 py-0.5 text-[10px] font-semibold text-[#9A5B13]">
                    {inc.verificationLabel || 'Reported by user — not independently verified'}
                  </span>
                </div>

                <p className="text-[#4A5568] leading-relaxed">{inc.description}</p>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#6B7280] pt-1">
                  <span>
                    <strong className="text-[#1A202C]">Reported Fraud Location:</strong>{' '}
                    {[inc.incidentCity, inc.incidentState, inc.incidentCountry].filter(Boolean).join(', ') || 'Not specified'}
                  </span>
                  {inc.scanId && (
                    <span className="text-[#1F5E4B] font-medium">Linked Scan #{inc.scanId}</span>
                  )}
                  {inc.transactionRef && (
                    <span>Ref: <code className="text-[#1A202C]">{inc.transactionRef}</code></span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Profile section ──────────────────────────────────────────────────────────

function MyProfile({ user, onUpdateConsent }) {
  const [updatingConsent, setUpdatingConsent] = useState(false);
  const [consentMessage, setConsentMessage] = useState('');
  const consentGranted = Boolean(user?.locationConsent);

  async function handleToggleConsent() {
    setUpdatingConsent(true);
    setConsentMessage('');
    try {
      await onUpdateConsent(!consentGranted);
      setConsentMessage(
        !consentGranted
          ? 'One-time application location consent granted.'
          : 'Application location consent revoked. You will be asked again before running a scan.'
      );
    } catch (err) {
      setConsentMessage(err?.message || 'Failed to update location consent preference.');
    } finally {
      setUpdatingConsent(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-[#E2E4E9] bg-white p-6">
        <h3 className="mb-5 font-semibold text-[#1A202C]">Account &amp; Privacy Settings</h3>

        <div className="flex items-center gap-4 mb-6 pb-6 border-b border-[#E2E4E9]">
          <div className="h-14 w-14 flex items-center justify-center rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] text-[#1F5E4B] text-xl font-bold shrink-0">
            {user?.name?.charAt(0)?.toUpperCase() ?? '?'}
          </div>
          <div>
            <p className="font-bold text-[#1A202C]">{user?.name}</p>
            <p className="text-sm text-[#6B7280]">{user?.email}</p>
            <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium bg-[#ECF4F1] text-[#1F5E4B] border border-[#C5DDD5] rounded px-2 py-0.5">
              <ShieldCheck size={10} /> Authenticated Account
            </span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 mb-6">
          {[
            { label: 'Full Name', value: user?.name },
            { label: 'Email Address', value: user?.email },
            { label: 'Account Role', value: user?.role === 'admin' ? 'Administrator' : 'Standard User' },
            {
              label: 'Member Since',
              value: user?.createdAt
                ? new Date(user.createdAt).toLocaleDateString('en-IN', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })
                : '—',
            },
          ].map(({ label, value }) => (
            <div key={label}>
              <p className="mb-1.5 text-xs font-semibold text-[#6B7280] uppercase tracking-wider">{label}</p>
              <p className="rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] px-4 py-2.5 text-sm text-[#1A202C]">
                {value ?? '—'}
              </p>
            </div>
          ))}
        </div>

        <div className="rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] p-4 text-xs text-[#4A5568] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-[#1F5E4B] flex items-center gap-1.5">
              <Lock size={14} /> Application-Level Location Consent
            </p>
            <span
              className={`rounded px-2.5 py-0.5 text-[10px] font-semibold border ${
                consentGranted
                  ? 'bg-[#EEF7F1] text-[#1F6E43] border-[#C6E2D1]'
                  : 'bg-[#FDF6EC] text-[#9A5B13] border-[#EED7B4]'
              }`}
            >
              {consentGranted ? 'Granted' : 'Not Granted / Revoked'}
            </span>
          </div>
          <p className="text-[#4A5568] leading-relaxed">
            Every scan acquires fresh browser GPS (<code className="text-[#1F5E4B] font-mono">maximumAge: 0</code>) with zero background tracking. Revoking application consent will prompt you again before your next scan.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={updatingConsent}
              onClick={handleToggleConsent}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors border disabled:opacity-50 ${
                consentGranted
                  ? 'border-[#EFC5C5] bg-white text-[#A62626] hover:bg-[#FDF2F2]'
                  : 'border-[#1F5E4B] bg-[#1F5E4B] text-white hover:bg-[#17493A]'
              }`}
            >
              {updatingConsent
                ? 'Updating…'
                : consentGranted
                ? 'Revoke Location Consent'
                : 'Grant Location Consent'}
            </button>
            <Link to="/privacy-policy" className="text-[#1F5E4B] font-medium underline hover:text-[#17493A]">
              Privacy Policy
            </Link>
            <Link to="/terms" className="text-[#1F5E4B] font-medium underline hover:text-[#17493A]">
              Terms &amp; Conditions
            </Link>
          </div>
          {consentMessage && <p className="text-[11px] font-medium text-[#1F5E4B]">{consentMessage}</p>}
        </div>
      </div>
    </div>
  );
}

// ── Safety Guide section ─────────────────────────────────────────────────────

function SafetySection() {
  return (
    <div className="rounded-lg border border-[#E2E4E9] bg-white p-6 space-y-4">
      <h3 className="font-semibold text-[#1A202C]">Cyber Safety &amp; Helpline Resources</h3>
      <p className="text-sm text-[#4A5568]">
        If you suspect financial cyber fraud, call National Cyber Crime Helpline <strong className="text-[#1A202C]">1930</strong> immediately and report via <strong className="text-[#1F5E4B]">cybercrime.gov.in</strong>.
      </p>
      <Link
        to="/safety-guide"
        className="inline-flex items-center gap-2 rounded-lg bg-[#1F5E4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17493A] transition-colors"
      >
        Open Full Safety Guide <ExternalLink size={14} />
      </Link>
    </div>
  );
}

// ── Main export ────────────────────────────────────────────────────────────────

export default function UserDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, logout, saveLocationConsent } = useAuth();

  const urlTab = searchParams.get('tab') || 'overview';
  const urlScanId = searchParams.get('scanId') || '';

  const [active, setActive] = useState(
    SIDEBAR_ITEMS.some((i) => i.id === urlTab) ? urlTab : 'overview'
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedScan, setSelectedScan] = useState(null);

  // Scan history state
  const [scans, setScans] = useState([]);
  const [scanTotal, setScanTotal] = useState(null);
  const [scanSummary, setScanSummary] = useState(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState('');
  const [pagination, setPagination] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);

  // Incidents state
  const [incidents, setIncidents] = useState([]);
  const [incidentTotal, setIncidentTotal] = useState(0);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [incidentsError, setIncidentsError] = useState('');

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t && SIDEBAR_ITEMS.some((i) => i.id === t) && t !== active) {
      setActive(t);
    }
  }, [searchParams, active]);

  const SECTION_TITLES = {
    overview: 'Dashboard Overview',
    scanner: 'Threat Scanner',
    history: 'Scan History',
    incidents: 'Fraud Incident Reports',
    profile: 'Account & Profile',
    safety: 'Safety Guide',
  };

  const fetchScans = useCallback(async (page = 1) => {
    setScanLoading(true);
    setScanError('');
    try {
      const result = await getScanHistory({ page, limit: 20 });
      setScans(result.data ?? []);
      setScanSummary(result.summary ?? null);
      setPagination(result.pagination ?? null);
      setScanTotal(result.pagination?.total ?? 0);
    } catch (err) {
      setScanError(err.message ?? 'Failed to load scan history.');
    } finally {
      setScanLoading(false);
    }
  }, []);

  const fetchIncidents = useCallback(async () => {
    setIncidentsLoading(true);
    setIncidentsError('');
    try {
      const result = await getMyIncidents({ page: 1, limit: 25 });
      setIncidents(result.data ?? []);
      setIncidentTotal(result.pagination?.total ?? (result.data?.length ?? 0));
    } catch (err) {
      setIncidentsError(err.message ?? 'Failed to load fraud reports.');
    } finally {
      setIncidentsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchScans(1);
    fetchIncidents();
  }, [fetchScans, fetchIncidents]);

  useEffect(() => {
    if (active === 'history') {
      fetchScans(currentPage);
    } else if (active === 'incidents') {
      fetchIncidents();
    }
  }, [active, currentPage, fetchScans, fetchIncidents]);

  function handleSelectTab(tab, extraScanId = null) {
    setActive(tab);
    setCurrentPage(1);
    const next = { tab };
    if (extraScanId) next.scanId = String(extraScanId);
    setSearchParams(next, { replace: true });
  }

  async function handleLogout() {
    await logout();
    navigate('/', { replace: true });
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1A202C] flex">
      <Sidebar
        active={active}
        setActive={handleSelectTab}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        user={user}
        onLogout={handleLogout}
      />

      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex items-center gap-3 border-b border-[#E2E4E9] bg-white px-5 py-4 sticky top-0 z-10">
          <button
            type="button"
            aria-label="Open sidebar"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg border border-[#E2E4E9] p-2 text-[#4A5568] hover:text-[#1A202C] hover:bg-[#F3F2EE] lg:hidden"
          >
            <Menu size={20} />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-bold text-[#1A202C] truncate">{SECTION_TITLES[active]}</h1>
            <p className="text-xs text-[#6B7280] hidden sm:block">
              {user?.name} · CyberShield User Console
            </p>
          </div>
          <Link to="/" className="text-xs font-medium text-[#4A5568] hover:text-[#1F5E4B] transition-colors shrink-0">
            ← Home
          </Link>
        </header>

        <main className="flex-1 overflow-y-auto p-5">
          {active === 'overview' && (
            <Overview
              setActive={handleSelectTab}
              scans={scans}
              scanTotal={scanTotal}
              summary={scanSummary}
              incidentTotal={incidentTotal}
              scanLoading={scanLoading}
              onInspectScan={setSelectedScan}
            />
          )}

          {active === 'scanner' && (
            <div className="rounded-xl overflow-hidden border border-[#E2E4E9]">
              <UnifiedScanner />
            </div>
          )}

          {active === 'history' && (
            <ScanHistory
              scans={scans}
              scanLoading={scanLoading}
              scanError={scanError}
              pagination={pagination}
              onPageChange={(p) => setCurrentPage(p)}
              onInspectScan={setSelectedScan}
            />
          )}

          {active === 'incidents' && (
            <FraudIncidentsSection
              scans={scans}
              incidents={incidents}
              loading={incidentsLoading}
              error={incidentsError}
              preselectedScanId={urlScanId}
              onCreated={fetchIncidents}
            />
          )}

          {active === 'profile' && (
            <MyProfile user={user} onUpdateConsent={saveLocationConsent} />
          )}
          {active === 'safety' && <SafetySection />}
        </main>
      </div>

      <ScanDetailModal
        scan={selectedScan}
        onClose={() => setSelectedScan(null)}
        onReportIncident={(scanId) => {
          setSelectedScan(null);
          handleSelectTab('incidents', scanId);
        }}
      />
    </div>
  );
}
