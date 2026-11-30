/**
 * CyberShield Phase 5.4 — Admin Threat Analytics Section
 *
 * Implements real analytics visualization via GET /api/admin/analytics:
 *  - Date range filters: 7 Days, 30 Days, 90 Days
 *  - Daily scan volume & high-risk threat trends (AreaChart)
 *  - Average risk score by scan vector (BarChart)
 *  - High-risk threat proportion and volume metrics
 *  - Real data only — no fabricated statistics
 */

import { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  Calendar,
  ShieldAlert,
  BarChart3,
  Activity,
  PieChart as PieIcon,
  RotateCcw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  Legend,
} from 'recharts';
import { getAdminAnalytics } from '../../services/admin';
import { useAdminTheme } from './AdminThemeContext';
import {
  AdminCard,
  AdminStatCard,
  AdminLoadingSkeleton,
  AdminErrorState,
  AdminEmptyState,
} from './AdminCommon';

export default function AdminAnalyticsSection() {
  const { isDark, textPrimary, textMuted, border, chartColors } = useAdminTheme();

  const [days, setDays] = useState(30);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAdminAnalytics({ days });
      setAnalytics(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const dailyTrends = analytics?.dailyTrends || [];
  const avgRiskByType = analytics?.avgRiskByType || [];
  const totalPeriodScans = analytics?.totalScans ?? 0;
  const highRiskPeriodCount = analytics?.highRiskCount ?? 0;
  const highRiskPercentage =
    totalPeriodScans > 0 ? Math.round((highRiskPeriodCount / totalPeriodScans) * 100) : 0;

  // Format Avg Risk Data for Bar Chart
  const formattedAvgRisk = avgRiskByType.map((item) => ({
    name: item.scanType ? item.scanType.toUpperCase() : 'UNKNOWN',
    avgScore: item.avgRiskScore ?? 0,
    totalScans: item.totalScans ?? 0,
    color:
      item.scanType === 'url'
        ? '#06b6d4'
        : item.scanType === 'sms'
        ? '#8b5cf6'
        : item.scanType === 'email'
        ? '#f59e0b'
        : '#ec4899',
  }));

  return (
    <div className="space-y-6">
      {/* Date Range Selector Toolbar */}
      <AdminCard>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Calendar size={18} className={isDark ? 'text-emerald-400' : 'text-blue-600'} />
            <div>
              <h3 className={`font-semibold text-sm ${textPrimary}`}>Threat Analytics Window</h3>
              <p className={`text-xs ${textMuted}`}>Select retrospective analysis period</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {[
              { label: '7 Days', value: 7 },
              { label: '30 Days', value: 30 },
              { label: '90 Days', value: 90 },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setDays(option.value)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition border ${
                  days === option.value
                    ? isDark
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                      : 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : isDark
                    ? 'bg-slate-900 border-white/10 text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {option.label}
              </button>
            ))}

            <button
              type="button"
              onClick={fetchAnalytics}
              title="Refresh analytics data"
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
      </AdminCard>

      {/* Error state */}
      {error && <AdminErrorState error={error} onRetry={fetchAnalytics} />}

      {/* Analytics KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <AdminStatCard
          label={`Total Scans (${days}d Period)`}
          value={totalPeriodScans}
          sublabel="Volume in selected timeframe"
          icon={TrendingUp}
          colorScheme="cyan"
          loading={loading}
        />
        <AdminStatCard
          label={`High Risk Detections (${days}d)`}
          value={highRiskPeriodCount}
          sublabel="Score ≥ 60 in period"
          icon={ShieldAlert}
          colorScheme="rose"
          loading={loading}
        />
        <AdminStatCard
          label="High Risk Proportion"
          value={`${highRiskPercentage}%`}
          sublabel={`${highRiskPeriodCount} of ${totalPeriodScans} scans flagged`}
          icon={Activity}
          colorScheme={highRiskPercentage > 40 ? 'rose' : highRiskPercentage > 20 ? 'amber' : 'emerald'}
          loading={loading}
        />
      </div>

      {/* Daily Trends Area Chart */}
      <AdminCard
        header={`Daily Scan Activity & Threat Trends (${days} Days)`}
        titleIcon={TrendingUp}
        action={
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-cyan-400" />
              <span className={textMuted}>Total Scans</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              <span className={textMuted}>High Risk (≥60)</span>
            </span>
          </div>
        }
      >
        <p className={`text-xs ${textMuted} mb-4`}>
          Daily timeline tracking total user analysis volume against confirmed threat detections
        </p>

        {loading && !analytics ? (
          <AdminLoadingSkeleton type="chart" />
        ) : dailyTrends.length === 0 ? (
          <AdminEmptyState
            title="No trend data in this period"
            description={`No scans were recorded during the past ${days} days.`}
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyTrends} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                <defs>
                  <linearGradient id="totalScansGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="highRiskGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} />
                <XAxis
                  dataKey="date"
                  stroke={isDark ? '#64748b' : '#94a3b8'}
                  fontSize={11}
                  tickLine={false}
                />
                <YAxis
                  stroke={isDark ? '#64748b' : '#94a3b8'}
                  fontSize={11}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chartColors.tooltipBg,
                    borderColor: chartColors.tooltipBorder,
                    borderRadius: '12px',
                    color: chartColors.tooltipText,
                    fontSize: '12px',
                  }}
                  formatter={(val, name) => [
                    `${val} scans`,
                    name === 'scanCount' ? 'Total Scans' : 'High Risk',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="scanCount"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#totalScansGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="highRiskCount"
                  stroke="#ef4444"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#highRiskGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </AdminCard>

      {/* Average Risk Score by Vector Bar Chart */}
      <AdminCard header="Average Risk Score by Attack Vector" titleIcon={BarChart3}>
        <p className={`text-xs ${textMuted} mb-4`}>
          Evaluation intensity across attack surfaces. Higher score indicates greater severity among scanned targets.
        </p>

        {loading && !analytics ? (
          <AdminLoadingSkeleton type="chart" />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={formattedAvgRisk} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} />
                <XAxis
                  dataKey="name"
                  stroke={isDark ? '#64748b' : '#94a3b8'}
                  fontSize={12}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  stroke={isDark ? '#64748b' : '#94a3b8'}
                  fontSize={11}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.03)' }}
                  contentStyle={{
                    backgroundColor: chartColors.tooltipBg,
                    borderColor: chartColors.tooltipBorder,
                    borderRadius: '12px',
                    color: chartColors.tooltipText,
                    fontSize: '12px',
                  }}
                  formatter={(value, _, item) => [
                    `${value} / 100 (Total Scans: ${item.payload.totalScans})`,
                    'Average Risk Score',
                  ]}
                />
                <Bar dataKey="avgScore" radius={[6, 6, 0, 0]}>
                  {formattedAvgRisk.map((entry, index) => (
                    <Cell key={`avg-cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3 border-t border-inherit pt-3">
          {formattedAvgRisk.map((item) => (
            <div key={item.name} className="p-2.5 rounded-xl border border-inherit text-center">
              <span className="text-[11px] font-semibold opacity-70 block">{item.name}</span>
              <span className="text-base font-bold font-mono" style={{ color: item.color }}>
                {item.avgScore}
              </span>
              <span className="text-[10px] text-slate-500 block">
                {item.totalScans} {item.totalScans === 1 ? 'scan' : 'scans'}
              </span>
            </div>
          ))}
        </div>
      </AdminCard>
    </div>
  );
}

