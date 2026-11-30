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
  url:   { icon: LinkIcon,           color: 'text-cyan-400',   bg: 'bg-cyan-400/10',   label: 'URL' },
  sms:   { icon: MessageSquareText,  color: 'text-violet-400', bg: 'bg-violet-400/10', label: 'SMS' },
  email: { icon: Mail,               color: 'text-amber-400',  bg: 'bg-amber-400/10',  label: 'Email' },
  upi:   { icon: CreditCard,         color: 'text-rose-400',   bg: 'bg-rose-400/10',   label: 'UPI' },
};

function scanTypeConfig(type) {
  return SCAN_TYPE_CONFIG[type] ?? {
    icon: ScanSearch,
    color: 'text-slate-400',
    bg: 'bg-slate-400/10',
    label: type ?? 'Unknown',
  };
}

function RiskBadge({ category }) {
  if (!category) return null;
  const lower = category.toLowerCase();
  const cls = lower.includes('high')
    ? 'bg-rose-500/15 text-rose-400 border-rose-500/20'
    : lower.includes('suspicious') || lower.includes('moderate')
    ? 'bg-amber-400/15 text-amber-400 border-amber-400/20'
    : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20';
  return (
    <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full border ${cls}`}>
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
          className="fixed inset-0 z-20 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        className={`fixed top-0 left-0 z-30 flex h-full w-64 flex-col border-r border-white/10 bg-[#0a1128] transition-transform duration-300 lg:static lg:translate-x-0 lg:z-auto ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="rounded-lg bg-cyan-400/10 p-1.5 text-cyan-400">
              <ShieldCheck size={20} />
            </div>
            <span className="font-bold text-white">
              Cyber<span className="text-cyan-400">Shield</span>
            </span>
          </Link>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:text-white lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <div className="border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-400/20 text-cyan-400 font-bold text-sm shrink-0">
              {initial}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{user?.name}</p>
              <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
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
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-cyan-400/15 text-cyan-300'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                }`}
              >
                <Icon size={17} className={isActive ? 'text-cyan-400' : ''} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 px-3 py-4">
          <button
            id="dashboard-logout"
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 hover:bg-rose-500/10 hover:text-rose-400 transition"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-cyan-500/30 bg-[#0d1527] p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`rounded-xl p-2.5 ${cfg.bg} ${cfg.color}`}>
              <Icon size={20} />
            </div>
            <div>
              <h3 id="scan-detail-title" className="text-lg font-bold text-white">
                {cfg.label} Scan Details #{scan.id}
              </h3>
              <p className="text-xs text-slate-400">
                {new Date(scan.createdAt).toLocaleString()}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-slate-800 bg-[#080d18] p-3">
            <span className="text-slate-400 block">Risk Score</span>
            <span className="text-lg font-bold text-white">{scan.riskScore} / 100</span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#080d18] p-3">
            <span className="text-slate-400 block mb-1">Risk Category</span>
            <RiskBadge category={scan.riskCategory} />
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#080d18] p-3 text-xs space-y-1">
          <span className="text-slate-400 block font-semibold">Safe Input Summary</span>
          <span className="font-mono text-slate-200 break-all">{scan.inputSummary || '—'}</span>
        </div>

        {/* Matched Indicators */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Matched Security Indicators ({scan.indicators?.length ?? 0})
          </p>
          {scan.indicators?.length > 0 ? (
            <ul className="space-y-1.5 text-xs">
              {scan.indicators.map((ind, idx) => (
                <li
                  key={ind.id || idx}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-slate-200"
                >
                  <span>{ind.label || ind.id}</span>
                  <span className="font-mono text-amber-300 shrink-0">+{ind.weight ?? 0}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400">No heuristic warning indicators matched.</p>
          )}
        </div>

        {/* Own Scan Location */}
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-cyan-300">
              <MapPin size={14} /> Attached Scan Location (Your Device at Scan Time)
            </span>
            {scan.location?.source && (
              <span className="font-mono text-[10px] rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-cyan-200">
                {scan.location.source}
              </span>
            )}
          </div>
          {scan.location ? (
            <div className="grid sm:grid-cols-2 gap-2 pt-1 text-slate-300">
              <div>
                <span className="text-slate-400">Coordinates: </span>
                <span className="font-mono text-white">
                  {scan.location.latitude != null && scan.location.longitude != null
                    ? `${Number(scan.location.latitude).toFixed(5)}, ${Number(scan.location.longitude).toFixed(5)}`
                    : 'Unavailable'}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Accuracy / Place: </span>
                <span className="text-white">
                  {scan.location.accuracyMeters != null
                    ? `±${Math.round(scan.location.accuracyMeters)}m`
                    : [scan.location.city, scan.location.state, scan.location.country]
                        .filter(Boolean)
                        .join(', ') || 'Recorded'}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-slate-400">
              No device location telemetry attached to this scan record.
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => onReportIncident(scan.id)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300"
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
          { label: 'Total Scans', value: scanLoading ? '…' : scanTotal ?? 0, icon: ScanSearch, color: 'text-cyan-400', bg: 'bg-cyan-400/10' },
          { label: 'URL Scans', value: scanLoading ? '…' : byType.url ?? 0, icon: LinkIcon, color: 'text-blue-400', bg: 'bg-blue-400/10' },
          { label: 'SMS Scans', value: scanLoading ? '…' : byType.sms ?? 0, icon: MessageSquareText, color: 'text-violet-400', bg: 'bg-violet-400/10' },
          { label: 'Email & UPI', value: scanLoading ? '…' : (byType.email ?? 0) + (byType.upi ?? 0), icon: Mail, color: 'text-amber-400', bg: 'bg-amber-400/10' },
          { label: 'Fraud Reports', value: incidentTotal ?? 0, icon: FileWarning, color: 'text-rose-400', bg: 'bg-rose-400/10' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-2xl border border-white/10 bg-[#10192d] p-5">
              <div className={`mb-3 inline-flex rounded-xl p-2.5 ${card.bg} ${card.color}`}>
                <Icon size={20} />
              </div>
              <p className="text-2xl font-extrabold text-white">{card.value}</p>
              <p className="mt-1 text-xs text-slate-400">{card.label}</p>
            </div>
          );
        })}
      </div>

      {/* Recent Activity */}
      <div className="rounded-2xl border border-white/10 bg-[#10192d] p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-white">Recent Scans</h3>
          <button
            type="button"
            onClick={() => setActive('history')}
            className="text-xs text-cyan-400 hover:text-cyan-300 transition flex items-center gap-1"
          >
            View all <ChevronRight size={13} />
          </button>
        </div>

        {scanLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 size={20} className="animate-spin text-slate-500" />
          </div>
        ) : scans.length === 0 ? (
          <div className="py-8 text-center">
            <ScanSearch size={28} className="mx-auto mb-2 text-slate-600" />
            <p className="text-sm text-slate-400">No scans yet.</p>
            <button
              type="button"
              onClick={() => setActive('scanner')}
              className="mt-3 text-xs text-cyan-400 hover:text-cyan-300 transition"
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
                className="flex flex-wrap items-center gap-3 py-2.5 border-b border-slate-800 last:border-0"
              >
                <div className={`rounded-lg bg-slate-800 p-2 ${cfg.color}`}>
                  <Icon size={14} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-200 truncate">
                    {cfg.label} Scan · {scan.inputSummary}
                  </p>
                  <p className="text-[11px] text-slate-400 flex items-center gap-2">
                    <span>{new Date(scan.createdAt).toLocaleString()}</span>
                    {scan.location && (
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <MapPin size={10} /> {scan.location.source}
                      </span>
                    )}
                  </p>
                </div>
                <RiskBadge category={scan.riskCategory} />
                <button
                  type="button"
                  onClick={() => onInspectScan(scan)}
                  className="text-xs text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
                >
                  <Eye size={13} /> Details
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Actions */}
      <div className="rounded-2xl border border-white/10 bg-[#10192d] p-6">
        <h3 className="mb-4 font-semibold text-white">Quick Actions</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: 'Run Scanner', icon: ScanSearch, color: 'text-cyan-400', bg: 'bg-cyan-400/10', tab: 'scanner' },
            { label: 'Scan History', icon: History, color: 'text-blue-400', bg: 'bg-blue-400/10', tab: 'history' },
            { label: 'Report Fraud Incident', icon: FileWarning, color: 'text-rose-400', bg: 'bg-rose-400/10', tab: 'incidents' },
            { label: 'Account Settings', icon: User, color: 'text-amber-400', bg: 'bg-amber-400/10', tab: 'profile' },
            { label: 'Safety Guide', icon: BookOpen, color: 'text-emerald-400', bg: 'bg-emerald-400/10', tab: 'safety' },
          ].map(({ label, icon: Icon, color, bg, tab }) => (
            <button
              key={label}
              type="button"
              onClick={() => setActive(tab)}
              className={`flex flex-col items-center gap-2 rounded-xl border border-white/10 ${bg} p-4 transition hover:border-white/20 hover:brightness-110`}
            >
              <Icon size={22} className={color} />
              <span className="text-xs font-medium text-slate-200 text-center">{label}</span>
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
      <div className="rounded-2xl border border-white/10 bg-[#10192d] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-white">Personal Scan History</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Showing only scans and device Scan Locations belonging to your account.
            </p>
          </div>
          {pagination && (
            <span className="text-xs text-slate-400">
              {pagination.total} scan{pagination.total !== 1 ? 's' : ''} total
            </span>
          )}
        </div>

        {scanLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 size={24} className="animate-spin text-slate-500" />
          </div>
        ) : scanError ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-sm text-rose-300">
            <AlertCircle size={15} className="shrink-0 text-rose-400" />
            <span>{scanError}</span>
          </div>
        ) : scans.length === 0 ? (
          <div className="py-12 text-center">
            <History size={32} className="mx-auto mb-3 text-slate-600" />
            <p className="text-slate-400">No scan records found.</p>
            <p className="mt-1 text-xs text-slate-500">Use the Threat Scanner tab to run a scan.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-left text-xs text-slate-400 uppercase tracking-wider">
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
                      <tr key={scan.id} className="border-b border-slate-800/60 last:border-0">
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 font-medium ${cfg.color}`}>
                            <Icon size={13} /> {cfg.label}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-300 max-w-[180px] truncate">
                          {scan.inputSummary || '—'}
                        </td>
                        <td className="py-3 pr-4">
                          <RiskBadge category={scan.riskCategory} />
                        </td>
                        <td className="py-3 pr-4 font-mono text-sm text-slate-300">
                          {scan.riskScore}
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          {scan.location ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                              <MapPin size={10} />
                              {scan.location.source}
                              {scan.location.accuracyMeters != null ? ` (±${Math.round(scan.location.accuracyMeters)}m)` : ''}
                            </span>
                          ) : (
                            <span className="text-slate-500">None</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-400 whitespace-nowrap">
                          {new Date(scan.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onInspectScan(scan)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-1 text-xs font-medium text-cyan-300 hover:border-cyan-400/50 hover:text-cyan-200"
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
              <div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-4">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => onPageChange(pagination.page - 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-slate-500 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={13} /> Previous
                </button>
                <span className="text-xs text-slate-400">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => onPageChange(pagination.page + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-slate-500 disabled:opacity-40 disabled:cursor-not-allowed"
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
      <div className="rounded-2xl border border-white/10 bg-[#10192d] p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="font-semibold text-white">Submit Fraud Incident Report (Optional)</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Record where an attempted fraud occurred (e.g., merchant city, caller region, or platform origin). This <strong className="text-slate-200">Reported Fraud Location</strong> is manually supplied by you — it is never copied from your device GPS and is always labeled{' '}
              <span className="text-amber-300 font-medium">&ldquo;Reported by user — not independently verified&rdquo;</span>.
            </p>
          </div>
          <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
            Separate from Scan GPS
          </span>
        </div>

        {formError && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
            <AlertCircle size={15} className="shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {successMsg && (
          <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="inc-category" className="block text-xs font-medium text-slate-300 mb-1.5">
                Fraud Category *
              </label>
              <select
                id="inc-category"
                value={fraudCategory}
                onChange={(e) => setFraudCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080d18] px-3 py-2.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                {FRAUD_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inc-date" className="block text-xs font-medium text-slate-300 mb-1.5">
                Incident Date *
              </label>
              <input
                id="inc-date"
                type="date"
                required
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080d18] px-3 py-2.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="inc-scan" className="block text-xs font-medium text-slate-300 mb-1.5">
                Linked Scan (Optional)
              </label>
              <select
                id="inc-scan"
                value={scanId}
                onChange={(e) => setScanId(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#080d18] px-3 py-2.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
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
              <label htmlFor="inc-city" className="block text-xs font-medium text-slate-300 mb-1.5">
                Reported Fraud City (Optional)
              </label>
              <input
                id="inc-city"
                type="text"
                value={incidentCity}
                onChange={(e) => setIncidentCity(e.target.value)}
                placeholder="e.g., Mumbai"
                className="w-full rounded-xl border border-slate-800 bg-[#080d18] px-3 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="inc-state" className="block text-xs font-medium text-slate-300 mb-1.5">
                Reported Fraud State (Optional)
              </label>
              <input
                id="inc-state"
                type="text"
                value={incidentState}
                onChange={(e) => setIncidentState(e.target.value)}
                placeholder="e.g., Maharashtra"
                className="w-full rounded-xl border border-slate-800 bg-[#080d18] px-3 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="inc-country" className="block text-xs font-medium text-slate-300 mb-1.5">
                Country (Optional)
              </label>
              <input
                id="inc-country"
                type="text"
                value={incidentCountry}
                onChange={(e) => setIncidentCountry(e.target.value)}
                placeholder="India"
                className="w-full rounded-xl border border-slate-800 bg-[#080d18] px-3 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="inc-ref" className="block text-xs font-medium text-slate-300 mb-1.5">
              Non-Sensitive Reference ID / Platform Name (Optional)
            </label>
            <input
              id="inc-ref"
              type="text"
              maxLength={120}
              value={transactionRef}
              onChange={(e) => setTransactionRef(e.target.value)}
              placeholder="e.g., Fake courier SMS link or merchant display name (NEVER enter PIN/OTP/password)"
              className="w-full rounded-xl border border-slate-800 bg-[#080d18] px-3 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="inc-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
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
              className="w-full rounded-xl border border-slate-800 bg-[#080d18] px-3 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none resize-y"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-60 transition"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <FileWarning size={14} />}
            Submit Fraud Incident Report
          </button>
        </form>
      </div>

      {/* My Reported Incidents List */}
      <div className="rounded-2xl border border-white/10 bg-[#10192d] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-white">My Reported Fraud Incidents</h3>
          <span className="text-xs text-slate-400">{incidents.length} report(s)</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 size={20} className="animate-spin text-slate-500" />
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-xs text-rose-300">
            {error}
          </div>
        ) : incidents.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            You have not submitted any fraud incident reports yet.
          </p>
        ) : (
          <div className="space-y-3">
            {incidents.map((inc) => (
              <div
                key={inc.id}
                className="rounded-xl border border-slate-800 bg-[#080d18] p-4 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">{inc.fraudCategory}</span>
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Calendar size={11} />
                      {inc.incidentDate ? String(inc.incidentDate).slice(0, 10) : '—'}
                    </span>
                  </div>
                  <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
                    {inc.verificationLabel || 'Reported by user — not independently verified'}
                  </span>
                </div>

                <p className="text-slate-300 leading-relaxed">{inc.description}</p>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400 pt-1">
                  <span>
                    <strong className="text-slate-300">Reported Fraud Location:</strong>{' '}
                    {[inc.incidentCity, inc.incidentState, inc.incidentCountry].filter(Boolean).join(', ') || 'Not specified'}
                  </span>
                  {inc.scanId && (
                    <span className="text-cyan-300">Linked Scan #{inc.scanId}</span>
                  )}
                  {inc.transactionRef && (
                    <span>Ref: <code className="text-slate-200">{inc.transactionRef}</code></span>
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
      <div className="rounded-2xl border border-white/10 bg-[#10192d] p-6">
        <h3 className="mb-5 font-semibold text-white">Account &amp; Privacy Settings</h3>

        <div className="flex items-center gap-4 mb-6 pb-6 border-b border-slate-800">
          <div className="h-16 w-16 flex items-center justify-center rounded-2xl bg-cyan-400/20 text-cyan-400 text-2xl font-bold shrink-0">
            {user?.name?.charAt(0)?.toUpperCase() ?? '?'}
          </div>
          <div>
            <p className="font-bold text-white">{user?.name}</p>
            <p className="text-sm text-slate-400">{user?.email}</p>
            <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] bg-cyan-400/10 text-cyan-300 border border-cyan-400/20 rounded-full px-2 py-0.5">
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
              <p className="mb-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider">{label}</p>
              <p className="rounded-xl border border-slate-800 bg-[#080d18] px-4 py-3 text-sm text-slate-300">
                {value ?? '—'}
              </p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 text-xs text-slate-300 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-cyan-300 flex items-center gap-1.5">
              <Lock size={14} /> Application-Level Location Consent
            </p>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold border ${
                consentGranted
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              {consentGranted ? 'Granted' : 'Not Granted / Revoked'}
            </span>
          </div>
          <p className="text-slate-400 leading-relaxed">
            Every scan acquires fresh browser GPS (<code className="text-cyan-300">maximumAge: 0</code>) with zero background tracking. Revoking application consent will prompt you again before your next scan.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={updatingConsent}
              onClick={handleToggleConsent}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition border disabled:opacity-50 ${
                consentGranted
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                  : 'border-cyan-400/30 bg-cyan-400/15 text-cyan-300 hover:bg-cyan-400/25'
              }`}
            >
              {updatingConsent
                ? 'Updating…'
                : consentGranted
                ? 'Revoke Location Consent'
                : 'Grant Location Consent'}
            </button>
            <Link to="/privacy-policy" className="text-cyan-400 underline hover:text-cyan-300">
              Privacy Policy
            </Link>
            <Link to="/terms" className="text-cyan-400 underline hover:text-cyan-300">
              Terms &amp; Conditions
            </Link>
          </div>
          {consentMessage && <p className="text-[11px] text-cyan-200">{consentMessage}</p>}
        </div>
      </div>
    </div>
  );
}

// ── Safety Guide section ─────────────────────────────────────────────────────

function SafetySection() {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#10192d] p-6 space-y-4">
      <h3 className="font-semibold text-white">Cyber Safety &amp; Helpline Resources</h3>
      <p className="text-sm text-slate-300">
        If you suspect financial cyber fraud, call National Cyber Crime Helpline <strong className="text-white">1930</strong> immediately and report via <strong className="text-cyan-300">cybercrime.gov.in</strong>.
      </p>
      <Link
        to="/safety-guide"
        className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-300 transition"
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
    <div className="min-h-screen bg-[#080d18] text-slate-100 flex">
      <Sidebar
        active={active}
        setActive={handleSelectTab}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        user={user}
        onLogout={handleLogout}
      />

      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex items-center gap-3 border-b border-white/10 bg-[#080d18]/80 px-5 py-4 backdrop-blur-sm sticky top-0 z-10">
          <button
            type="button"
            aria-label="Open sidebar"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg border border-white/10 p-2 text-slate-400 hover:text-white hover:bg-white/5 lg:hidden"
          >
            <Menu size={20} />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-bold text-white truncate">{SECTION_TITLES[active]}</h1>
            <p className="text-xs text-slate-400 hidden sm:block">
              {user?.name} · CyberShield User Console
            </p>
          </div>
          <Link to="/" className="text-xs text-slate-400 hover:text-cyan-400 transition shrink-0">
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
            <div className="rounded-2xl overflow-hidden border border-white/10">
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
