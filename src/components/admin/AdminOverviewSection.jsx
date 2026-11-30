/**
 * CyberShield Phase 5.4 — Admin Overview Section
 *
 * Displays live administrative statistics fetched from GET /api/admin/stats:
 *  - Total Users
 *  - Total Scans
 *  - High Risk Scans (risk_score >= 60)
 *  - Scans in Last 24 Hours
 *  - Breakdown by Scan Type (URL, SMS, Email, UPI)
 *  - Breakdown by Risk Category (Low, Suspicious, High)
 *
 * Features responsive charts using Recharts and theme-aware coloring.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  ScanSearch,
  ShieldAlert,
  Clock,
  TrendingUp,
  PieChart as PieIcon,
  BarChart3,
  ShieldCheck,
  Shield,
  Activity,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  PieChart,
  Pie,
  Legend,
} from 'recharts';
import { getAdminStats } from '../../services/admin';
import { useAdminTheme } from './AdminThemeContext';
import {
  AdminStatCard,
  AdminCard,
  AdminLoadingSkeleton,
  AdminErrorState,
} from './AdminCommon';

export default function AdminOverviewSection({ onNavigateTab }) {
  const { isDark, textPrimary, textMuted, border, chartColors } = useAdminTheme();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAdminStats();
      setStats(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <AdminLoadingSkeleton type="cards" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <AdminLoadingSkeleton type="chart" />
          <AdminLoadingSkeleton type="chart" />
        </div>
      </div>
    );
  }

  if (error && !stats) {
    return <AdminErrorState error={error} onRetry={fetchStats} />;
  }

  // Format Scan Type Data for Recharts
  const scanTypeData = [
    { type: 'URL', count: stats?.byType?.url ?? 0, color: '#1F5E4B' },
    { type: 'SMS', count: stats?.byType?.sms ?? 0, color: '#2B4C7E' },
    { type: 'Email', count: stats?.byType?.email ?? 0, color: '#9A5B13' },
    { type: 'UPI', count: stats?.byType?.upi ?? 0, color: '#A62626' },
  ];

  // Format Risk Category Data for Recharts
  const riskCategoryData = [
    {
      name: 'Low Risk',
      value: stats?.byRisk?.['Low Risk Indicators'] ?? 0,
      color: '#1F6E43',
      range: '0–29',
    },
    {
      name: 'Suspicious',
      value: stats?.byRisk?.['Suspicious'] ?? 0,
      color: '#B46916',
      range: '30–59',
    },
    {
      name: 'High Risk',
      value: stats?.byRisk?.['High Risk Indicators'] ?? 0,
      color: '#A62626',
      range: '60–100',
    },
  ];

  const totalCategorizedScans = riskCategoryData.reduce((acc, c) => acc + c.value, 0);

  return (
    <div className="space-y-6">
      {/* Real-time KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <AdminStatCard
          label="Total Registered Users"
          value={stats?.totalUsers ?? 0}
          sublabel="All system user accounts"
          icon={Users}
          colorScheme="blue"
          loading={loading}
          onClick={() => onNavigateTab?.('users')}
        />
        <AdminStatCard
          label="Total Scans Executed"
          value={stats?.totalScans ?? 0}
          sublabel="Across all analysis engines"
          icon={ScanSearch}
          colorScheme="cyan"
          loading={loading}
          onClick={() => onNavigateTab?.('scans')}
        />
        <AdminStatCard
          label="High Risk Threat Detections"
          value={stats?.highRiskScans ?? 0}
          sublabel="Score ≥ 60 (CyberShield standard)"
          icon={ShieldAlert}
          colorScheme="rose"
          loading={loading}
          onClick={() => onNavigateTab?.('scans', { riskCategory: 'High Risk Indicators' })}
        />
        <AdminStatCard
          label="Scans in Last 24 Hours"
          value={stats?.scansLast24h ?? 0}
          sublabel="Recent 24-hour activity"
          icon={Clock}
          colorScheme="emerald"
          loading={loading}
          onClick={() => onNavigateTab?.('scans', { period: '24h' })}
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Scans by Type Bar Chart */}
        <AdminCard
          header="Scans by Vector / Type"
          titleIcon={BarChart3}
          action={
            <button
              type="button"
              onClick={() => onNavigateTab?.('scans')}
              className={`text-xs font-semibold flex items-center gap-1 ${
                isDark ? 'text-[#84B8A5] hover:text-[#A3CCBD]' : 'text-[#1F5E4B] hover:text-[#17493A]'
              }`}
            >
              View Scans <ArrowUpRight size={13} />
            </button>
          }
        >
          <p className={`text-xs ${textMuted} mb-4`}>
            Distribution across supported security scanners (URL, SMS, Email, UPI) &bull; Click vector to filter
          </p>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={scanTypeData}
                margin={{ top: 10, right: 10, left: -20, bottom: 5 }}
                onClick={(e) => {
                  if (e && e.activePayload && e.activePayload[0]) {
                    const typeKey = e.activePayload[0].payload.type.toLowerCase();
                    onNavigateTab?.('scans', { scanType: typeKey });
                  }
                }}
              >
                <XAxis
                  dataKey="type"
                  stroke={isDark ? '#64748b' : '#94a3b8'}
                  fontSize={12}
                  tickLine={false}
                />
                <YAxis
                  stroke={isDark ? '#64748b' : '#94a3b8'}
                  fontSize={12}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)' }}
                  contentStyle={{
                    backgroundColor: chartColors.tooltipBg,
                    borderColor: chartColors.tooltipBorder,
                    borderRadius: '12px',
                    color: chartColors.tooltipText,
                    fontSize: '12px',
                    boxShadow: '0 4px 20px rgba(0,0,0,0.2)',
                  }}
                  formatter={(val, _name, item) => [`${val} scans (click to view)`, item?.payload?.type || 'Vector']}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {scanTypeData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.color}
                      cursor="pointer"
                      className="hover:opacity-80 transition-opacity"
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-2 border-t border-inherit pt-3 text-center">
            {scanTypeData.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => onNavigateTab?.('scans', { scanType: item.type.toLowerCase() })}
                title={`Filter scans by ${item.type}`}
                className={`p-1.5 rounded-md transition-colors focus:outline-none focus:ring-1 focus:ring-[#1F5E4B] group cursor-pointer ${
                  isDark ? 'hover:bg-[#22262C]' : 'hover:bg-[#F3F2EE]'
                }`}
              >
                <span className={`text-[11px] font-medium block ${textMuted}`}>{item.type}</span>
                <span className={`text-sm font-bold ${textPrimary}`}>{item.count}</span>
              </button>
            ))}
          </div>
        </AdminCard>

        {/* Threat Level Distribution Pie Chart */}
        <AdminCard
          header="Threat Risk Distribution"
          titleIcon={PieIcon}
          action={
            <span className={`text-xs px-2 py-0.5 rounded font-mono border ${border} ${isDark ? 'bg-[#141619]' : 'bg-[#F3F2EE]'} ${textPrimary}`}>
              {stats?.totalScans ?? 0} Scans
            </span>
          }
        >
          <p className={`text-xs ${textMuted} mb-4`}>
            Categorisation based on CyberShield risk scoring engine thresholds &bull; Click slice to filter
          </p>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={riskCategoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                  onClick={(entry) => {
                    if (entry && entry.name) {
                      const categoryMap = {
                        'High Risk': 'High Risk Indicators',
                        'Suspicious': 'Suspicious',
                        'Low Risk': 'Low Risk Indicators',
                      };
                      onNavigateTab?.('scans', { riskCategory: categoryMap[entry.name] || entry.name });
                    }
                  }}
                >
                  {riskCategoryData.map((entry, index) => (
                    <Cell
                      key={`cell-risk-${index}`}
                      fill={entry.color}
                      cursor="pointer"
                      className="hover:opacity-80 transition-opacity"
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: chartColors.tooltipBg,
                    borderColor: chartColors.tooltipBorder,
                    borderRadius: '12px',
                    color: chartColors.tooltipText,
                    fontSize: '12px',
                  }}
                  formatter={(value, name) => [`${value} scans (click to filter)`, name]}
                />
                <Legend
                  verticalAlign="bottom"
                  height={36}
                  formatter={(val) => <span className={`text-xs ${textPrimary}`}>{val}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-inherit pt-3 text-center text-xs">
            {riskCategoryData.map((item) => (
              <button
                key={item.name}
                type="button"
                onClick={() => {
                  const categoryMap = {
                    'High Risk': 'High Risk Indicators',
                    'Suspicious': 'Suspicious',
                    'Low Risk': 'Low Risk Indicators',
                  };
                  onNavigateTab?.('scans', { riskCategory: categoryMap[item.name] });
                }}
                title={`Filter scans by ${item.name}`}
                className={`p-1.5 rounded-md transition-colors flex flex-col items-center focus:outline-none focus:ring-1 focus:ring-[#1F5E4B] group cursor-pointer ${
                  isDark ? 'hover:bg-[#22262C]' : 'hover:bg-[#F3F2EE]'
                }`}
              >
                <span className="font-semibold text-xs" style={{ color: item.color }}>
                  {item.name}
                </span>
                <span className={`font-mono text-xs ${textPrimary}`}>
                  {item.value}{' '}
                  <span className={textMuted}>
                    ({totalCategorizedScans > 0 ? Math.round((item.value / totalCategorizedScans) * 100) : 0}%)
                  </span>
                </span>
                <span className={`text-[10px] ${textMuted}`}>Score {item.range}</span>
              </button>
            ))}
          </div>
        </AdminCard>
      </div>

      {/* CyberShield System Status & Threshold Guide */}
      <AdminCard header="CyberShield Threat Scoring Standards" titleIcon={Activity}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className={`p-4 rounded-lg border ${border} flex items-start gap-3`}>
            <div className={`rounded-md border p-2 shrink-0 ${
              isDark ? 'border-[#2F6E59] bg-[#1F5E4B]/20 text-[#84B8A5]' : 'border-[#C6E2D1] bg-[#EEF7F1] text-[#1F6E43]'
            }`}>
              <ShieldCheck size={20} />
            </div>
            <div>
              <h4 className={`text-sm font-semibold ${textPrimary}`}>Low Risk (0–29)</h4>
              <p className={`text-xs mt-1 ${textMuted}`}>
                Standard benign requests. Matched indicators do not exceed baseline trust threshold.
              </p>
            </div>
          </div>

          <div className={`p-4 rounded-lg border ${border} flex items-start gap-3`}>
            <div className={`rounded-md border p-2 shrink-0 ${
              isDark ? 'border-[#8A5415] bg-[#9A5B13]/20 text-[#E0AF6F]' : 'border-[#EED7B4] bg-[#FDF6EC] text-[#9A5B13]'
            }`}>
              <Shield size={20} />
            </div>
            <div>
              <h4 className={`text-sm font-semibold ${textPrimary}`}>Suspicious (30–59)</h4>
              <p className={`text-xs mt-1 ${textMuted}`}>
                Caution required. Detected non-standard parameters, urgency wording, or suspicious domain patterns.
              </p>
            </div>
          </div>

          <div className={`p-4 rounded-lg border ${border} flex items-start gap-3`}>
            <div className={`rounded-md border p-2 shrink-0 ${
              isDark ? 'border-[#8C2828] bg-[#A62626]/20 text-[#E59292]' : 'border-[#EFC5C5] bg-[#FDF2F2] text-[#A62626]'
            }`}>
              <ShieldAlert size={20} />
            </div>
            <div>
              <h4 className={`text-sm font-semibold ${textPrimary}`}>High Risk (60–100)</h4>
              <p className={`text-xs mt-1 ${textMuted}`}>
                Critical threat detected. Confirmed credential harvesting, IP hostnames, or fake payment handles.
              </p>
            </div>
          </div>
        </div>
      </AdminCard>
    </div>
  );
}

