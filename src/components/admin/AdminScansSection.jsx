/**
 * CyberShield Phase 5.4 — Admin Scan History Section
 *
 * Implements full scan record auditing via GET /api/admin/scans:
 *  - Displays all scans across all users.
 *  - Correctly preserves scans with user_id = NULL (anonymous scans).
 *  - Filters by scanType, riskCategory, and specific userId.
 *  - Expandable detail view revealing matched threat indicators and safe input summaries.
 *  - Visual risk score meter (0–29 Low, 30–59 Suspicious, 60–100 High).
 *  - Pagination controls.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  ScanSearch,
  Filter,
  ChevronDown,
  ChevronUp,
  User,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Shield,
  RotateCcw,
  Tag,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { getAdminScans } from '../../services/admin';
import { useAdminTheme } from './AdminThemeContext';
import {
  AdminCard,
  ScanTypeBadge,
  RiskBadge,
  AdminPagination,
  AdminLoadingSkeleton,
  AdminErrorState,
  AdminEmptyState,
} from './AdminCommon';

export default function AdminScansSection({ searchParams, setSearchParams }) {
  const { isDark, textPrimary, textMuted, border, bgCard } = useAdminTheme();

  const [scans, setScans] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Initialize filters from URL parameters if present
  const initialType = searchParams?.get('scanType') || '';
  const initialRisk = searchParams?.get('riskCategory') || '';
  const initialPeriod = searchParams?.get('period') || '';
  const initialUserId = searchParams?.get('userId') || '';

  const [scanType, setScanType] = useState(initialType);
  const [riskCategory, setRiskCategory] = useState(initialRisk);
  const [period, setPeriod] = useState(initialPeriod);
  const [userIdFilter, setUserIdFilter] = useState(initialUserId);
  const [activeUserId, setActiveUserId] = useState(initialUserId);
  const [limit, setLimit] = useState(20);
  const [page, setPage] = useState(1);

  // Expanded scan details state (Set of scan IDs)
  const [expandedIds, setExpandedIds] = useState(new Set());

  // Helper to synchronize active filters with URL query parameters
  const syncParamsToUrl = useCallback(
    (overrides = {}) => {
      if (!setSearchParams) return;
      const nextParams = {
        tab: 'scans',
        scanType: overrides.scanType !== undefined ? overrides.scanType : scanType,
        riskCategory: overrides.riskCategory !== undefined ? overrides.riskCategory : riskCategory,
        period: overrides.period !== undefined ? overrides.period : period,
        userId: overrides.userId !== undefined ? overrides.userId : activeUserId,
      };
      Object.keys(nextParams).forEach((key) => {
        if (!nextParams[key]) delete nextParams[key];
      });
      setSearchParams(nextParams, { replace: true });
    },
    [setSearchParams, scanType, riskCategory, period, activeUserId]
  );

  // Keep state in sync if URL searchParams change externally (e.g. Overview card clicks or browser back/forward)
  useEffect(() => {
    if (!searchParams) return;
    const urlType = searchParams.get('scanType') || '';
    const urlRisk = searchParams.get('riskCategory') || '';
    const urlPeriod = searchParams.get('period') || '';
    const urlUid = searchParams.get('userId') || '';

    setScanType(urlType);
    setRiskCategory(urlRisk);
    setPeriod(urlPeriod);
    setUserIdFilter(urlUid);
    setActiveUserId(urlUid);
  }, [searchParams]);

  const fetchScans = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getAdminScans({
        page,
        limit,
        scanType: scanType || undefined,
        riskCategory: riskCategory || undefined,
        userId: activeUserId ? Number(activeUserId) : undefined,
        period: period || undefined,
      });
      setScans(response.data || []);
      setPagination(response.pagination || { page, limit, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, limit, scanType, riskCategory, activeUserId, period]);

  useEffect(() => {
    fetchScans();
  }, [fetchScans]);

  function toggleExpand(id) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleUserIdSubmit(e) {
    e.preventDefault();
    const cleanId = userIdFilter.trim();
    setPage(1);
    setActiveUserId(cleanId);
    syncParamsToUrl({ userId: cleanId });
  }

  function handleClearFilters() {
    setScanType('');
    setRiskCategory('');
    setPeriod('');
    setUserIdFilter('');
    setActiveUserId('');
    setPage(1);
    if (setSearchParams) {
      setSearchParams({ tab: 'scans' }, { replace: true });
    }
  }

  const hasActiveFilters = Boolean(scanType || riskCategory || activeUserId || period);

  return (
    <div className="space-y-6">
      {/* Controls & Filter Bar */}
      <AdminCard>
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            {/* Scan Type Filter */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className={`font-semibold ${textMuted}`}>Type:</span>
              <select
                value={scanType}
                onChange={(e) => {
                  const val = e.target.value;
                  setScanType(val);
                  setPage(1);
                  syncParamsToUrl({ scanType: val });
                }}
                className={`rounded-xl px-2.5 py-1.5 text-xs border focus:outline-none ${
                  isDark
                    ? 'bg-slate-900 border-white/10 text-slate-200'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <option value="">All Vectors</option>
                <option value="url">URL</option>
                <option value="sms">SMS</option>
                <option value="email">Email</option>
                <option value="upi">UPI</option>
              </select>
            </div>

            {/* Risk Category Filter */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className={`font-semibold ${textMuted}`}>Category:</span>
              <select
                value={riskCategory}
                onChange={(e) => {
                  const val = e.target.value;
                  setRiskCategory(val);
                  setPage(1);
                  syncParamsToUrl({ riskCategory: val });
                }}
                className={`rounded-xl px-2.5 py-1.5 text-xs border focus:outline-none ${
                  isDark
                    ? 'bg-slate-900 border-white/10 text-slate-200'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <option value="">All Categories</option>
                <option value="Low Risk Indicators">Low Risk Indicators</option>
                <option value="Suspicious">Suspicious</option>
                <option value="High Risk Indicators">High Risk Indicators</option>
              </select>
            </div>

            {/* Timeframe Filter (Phase 5.4.2) */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className={`font-semibold ${textMuted}`}>Time:</span>
              <select
                value={period}
                onChange={(e) => {
                  const val = e.target.value;
                  setPeriod(val);
                  setPage(1);
                  syncParamsToUrl({ period: val });
                }}
                className={`rounded-xl px-2.5 py-1.5 text-xs border focus:outline-none ${
                  isDark
                    ? 'bg-slate-900 border-white/10 text-slate-200'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <option value="">All Time</option>
                <option value="24h">Last 24 Hours</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
              </select>
            </div>

            {/* User ID Filter Form */}
            <form onSubmit={handleUserIdSubmit} className="flex items-center gap-1.5 text-xs">
              <span className={`font-semibold ${textMuted}`}>User ID:</span>
              <input
                type="number"
                min="1"
                placeholder="e.g. 1"
                value={userIdFilter}
                onChange={(e) => setUserIdFilter(e.target.value)}
                className={`w-20 px-2.5 py-1.5 text-xs rounded-xl border focus:outline-none ${
                  isDark
                    ? 'bg-slate-900 border-white/10 text-slate-200'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              />
              <button
                type="submit"
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                  isDark
                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Filter
              </button>
            </form>
          </div>

          {/* Right items: Page limit & refresh */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs">
              <span className={textMuted}>Limit:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className={`rounded-xl px-2 py-1.5 text-xs border focus:outline-none ${
                  isDark
                    ? 'bg-slate-900 border-white/10 text-slate-200'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </select>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-xs text-rose-400 hover:text-rose-300 font-semibold px-2 py-1 rounded-lg border border-rose-500/20 bg-rose-500/10 transition"
              >
                Clear Filters
              </button>
            )}

            <button
              type="button"
              onClick={fetchScans}
              title="Refresh scans"
              className={`p-1.5 rounded-xl border transition ${
                isDark
                  ? 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <RotateCcw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* Active Filter Badges */}
        {hasActiveFilters && (
          <div className="mt-3 pt-3 border-t border-inherit flex items-center gap-2 flex-wrap text-xs">
            <span className={`text-[11px] font-semibold ${textMuted}`}>Active filters:</span>
            {scanType && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                Vector: {scanType.toUpperCase()}
                <button
                  type="button"
                  onClick={() => {
                    setScanType('');
                    setPage(1);
                    syncParamsToUrl({ scanType: '' });
                  }}
                  className="hover:text-white"
                >
                  &times;
                </button>
              </span>
            )}
            {riskCategory && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                Category: {riskCategory}
                <button
                  type="button"
                  onClick={() => {
                    setRiskCategory('');
                    setPage(1);
                    syncParamsToUrl({ riskCategory: '' });
                  }}
                  className="hover:text-white"
                >
                  &times;
                </button>
              </span>
            )}
            {period && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                Timeframe: {period === '24h' ? 'Last 24 Hours' : period === '7d' ? 'Last 7 Days' : 'Last 30 Days'}
                <button
                  type="button"
                  onClick={() => {
                    setPeriod('');
                    setPage(1);
                    syncParamsToUrl({ period: '' });
                  }}
                  className="hover:text-white"
                >
                  &times;
                </button>
              </span>
            )}
            {activeUserId && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                User: #{activeUserId}
                <button
                  type="button"
                  onClick={() => {
                    setUserIdFilter('');
                    setActiveUserId('');
                    setPage(1);
                    syncParamsToUrl({ userId: '' });
                  }}
                  className="hover:text-white"
                >
                  &times;
                </button>
              </span>
            )}
          </div>
        )}
      </AdminCard>

      {/* Error state */}
      {error && <AdminErrorState error={error} onRetry={fetchScans} />}

      {/* Scans Table */}
      <AdminCard header={`Scan Records (${pagination.total})`} titleIcon={ScanSearch}>
        {loading && scans.length === 0 ? (
          <AdminLoadingSkeleton rows={5} />
        ) : scans.length === 0 ? (
          <AdminEmptyState
            title="No scan records found"
            description={
              scanType || riskCategory || activeUserId
                ? 'No scans match the applied filters. Try adjusting your vector or category selection.'
                : 'No scan analysis records are present in the system.'
            }
            action={
              (scanType || riskCategory || activeUserId) && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    isDark ? 'bg-slate-800 text-slate-200 hover:bg-slate-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Clear Filters
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className={`border-b ${border} text-[11px] font-semibold uppercase tracking-wider ${textMuted}`}>
                  <th className="py-3 px-3">Scan ID</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Threat Evaluation</th>
                  <th className="py-3 px-3">Input Summary</th>
                  <th className="py-3 px-3">Submitted By</th>
                  <th className="py-3 px-3">Timestamp</th>
                  <th className="py-3 px-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-inherit">
                {scans.map((scan) => {
                  const isExpanded = expandedIds.has(scan.id);
                  return (
                    <tr
                      key={scan.id}
                      className={`transition-colors ${
                        isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-slate-50'
                      }`}
                    >
                      {/* Scan ID */}
                      <td className="py-3.5 px-3 font-mono text-[11px] text-slate-400">
                        #{scan.id}
                      </td>

                      {/* Scan Type */}
                      <td className="py-3.5 px-3">
                        <ScanTypeBadge scanType={scan.scanType} />
                      </td>

                      {/* Threat evaluation & score badge */}
                      <td className="py-3.5 px-3">
                        <RiskBadge category={scan.riskCategory} score={scan.riskScore} />
                      </td>

                      {/* Safe input summary */}
                      <td className={`py-3.5 px-3 font-mono text-xs max-w-xs truncate ${textPrimary}`} title={scan.inputSummary}>
                        {scan.inputSummary || '—'}
                      </td>

                      {/* Submitted By (User or Anonymous) */}
                      <td className="py-3.5 px-3">
                        {scan.userId ? (
                          <div className="flex flex-col">
                            <span className={`font-semibold ${textPrimary}`}>
                              {scan.userName || `User #${scan.userId}`}
                            </span>
                            <span className={`text-[10px] font-mono ${textMuted}`}>
                              {scan.userEmail || `ID: ${scan.userId}`}
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-500/10 text-slate-400 border border-slate-500/20">
                            Anonymous Scan
                          </span>
                        )}
                      </td>

                      {/* Date & Time */}
                      <td className={`py-3.5 px-3 text-xs ${textMuted} whitespace-nowrap`}>
                        {scan.createdAt ? scan.createdAt.replace('T', ' ').split('.')[0] : '—'}
                      </td>

                      {/* Expand Details Toggle */}
                      <td className="py-3.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleExpand(scan.id)}
                          className={`p-1 rounded-lg border transition ${
                            isDark
                              ? 'border-white/10 hover:bg-slate-800 text-slate-300'
                              : 'border-slate-200 hover:bg-slate-100 text-slate-700'
                          }`}
                          aria-label={isExpanded ? 'Collapse scan details' : 'Expand scan details'}
                        >
                          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Expanded Scan Indicator Details Drawer */}
            {scans.some((s) => expandedIds.has(s.id)) && (
              <div className="mt-4 space-y-3">
                {scans
                  .filter((s) => expandedIds.has(s.id))
                  .map((scan) => (
                    <div
                      key={`expanded-${scan.id}`}
                      className={`p-4 rounded-xl border ${border} ${
                        isDark ? 'bg-slate-900/60' : 'bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-inherit mb-3">
                        <div className="flex items-center gap-2">
                          <span className="font-bold font-mono text-xs text-rose-400">
                            Scan #{scan.id} Technical Indicators
                          </span>
                          <span className="text-[11px] text-slate-400 font-mono">
                            Score: {scan.riskScore}/100
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleExpand(scan.id)}
                          className="text-xs text-slate-400 hover:text-white"
                        >
                          Close
                        </button>
                      </div>

                      <div className="space-y-2">
                        <p className={`text-xs ${textMuted}`}>
                          <strong className={textPrimary}>Input Identifier:</strong>{' '}
                          <span className="font-mono">{scan.inputSummary}</span>
                        </p>

                        <div>
                          <p className={`text-xs font-semibold ${textPrimary} mb-1.5`}>
                            Matched Threat Indicators (
                            {Array.isArray(scan.indicators) ? scan.indicators.length : 0}):
                          </p>
                          {Array.isArray(scan.indicators) && scan.indicators.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                              {scan.indicators.map((ind, idx) => (
                                <div
                                  key={idx}
                                  className={`p-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                                    isDark ? 'bg-slate-900 border-white/10' : 'bg-white border-slate-200'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <span className={`font-semibold block truncate ${textPrimary}`}>
                                      {ind.label || ind.id}
                                    </span>
                                    <span className="font-mono text-[10px] text-slate-500">
                                      {ind.id}
                                    </span>
                                  </div>
                                  <span className="font-mono font-bold text-xs text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded shrink-0">
                                    +{ind.weight}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500 italic">
                              No threat indicators were triggered by this scan.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}

            {/* Pagination Controls */}
            <AdminPagination
              currentPage={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.total}
              limit={pagination.limit}
              loading={loading}
              onPageChange={(newPage) => setPage(newPage)}
            />
          </div>
        )}
      </AdminCard>
    </div>
  );
}

