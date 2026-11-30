/**
 * CyberShield Phase 5.4 — Reusable Admin UI Components
 *
 * Provides theme-aware cards, badges, stat cards, loading skeletons,
 * error states, empty states, and pagination controls for the Admin Panel.
 */

import {
  AlertTriangle,
  RotateCcw,
  Inbox,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  ShieldCheck,
  Shield,
  Link as LinkIcon,
  MessageSquareText,
  Mail,
  CreditCard,
  ScanSearch,
} from 'lucide-react';
import { useAdminTheme } from './AdminThemeContext';

// ── Admin Card ──────────────────────────────────────────────────────────────

export function AdminCard({ children, className = '', header, action, titleIcon: TitleIcon }) {
  const { bgCard, border, textPrimary, textMuted } = useAdminTheme();

  return (
    <div className={`rounded-2xl border ${border} ${bgCard} p-5 lg:p-6 transition-colors ${className}`}>
      {header && (
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-inherit pb-3.5">
          <div className="flex items-center gap-2.5">
            {TitleIcon && <TitleIcon size={18} className="text-inherit opacity-80" />}
            <h3 className={`font-semibold text-base ${textPrimary}`}>{header}</h3>
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

// ── Admin Stat / KPI Card ───────────────────────────────────────────────────

export function AdminStatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  colorScheme = 'emerald', // 'emerald' | 'blue' | 'amber' | 'rose' | 'violet' | 'cyan'
  loading = false,
  onClick,
  active = false,
}) {
  const { bgCard, border, textPrimary, textMuted, isDark } = useAdminTheme();

  const colorStyles = {
    emerald: {
      iconColor: isDark ? 'text-emerald-400' : 'text-emerald-600',
      iconBg: isDark ? 'bg-emerald-500/15' : 'bg-emerald-50',
      badge: isDark ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-emerald-50 text-emerald-700 border-emerald-200',
      activeRing: isDark ? 'ring-2 ring-emerald-400 border-emerald-400/80 shadow-[0_0_15px_rgba(16,185,129,0.25)]' : 'ring-2 ring-emerald-500 border-emerald-500 shadow-md',
    },
    blue: {
      iconColor: isDark ? 'text-blue-400' : 'text-blue-600',
      iconBg: isDark ? 'bg-blue-500/15' : 'bg-blue-50',
      badge: isDark ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-blue-50 text-blue-700 border-blue-200',
      activeRing: isDark ? 'ring-2 ring-blue-400 border-blue-400/80 shadow-[0_0_15px_rgba(59,130,246,0.25)]' : 'ring-2 ring-blue-500 border-blue-500 shadow-md',
    },
    amber: {
      iconColor: isDark ? 'text-amber-400' : 'text-amber-600',
      iconBg: isDark ? 'bg-amber-500/15' : 'bg-amber-50',
      badge: isDark ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : 'bg-amber-50 text-amber-700 border-amber-200',
      activeRing: isDark ? 'ring-2 ring-amber-400 border-amber-400/80 shadow-[0_0_15px_rgba(245,158,11,0.25)]' : 'ring-2 ring-amber-500 border-amber-500 shadow-md',
    },
    rose: {
      iconColor: isDark ? 'text-rose-400' : 'text-rose-600',
      iconBg: isDark ? 'bg-rose-500/15' : 'bg-rose-50',
      badge: isDark ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' : 'bg-rose-50 text-rose-700 border-rose-200',
      activeRing: isDark ? 'ring-2 ring-rose-400 border-rose-400/80 shadow-[0_0_15px_rgba(244,63,94,0.25)]' : 'ring-2 ring-rose-500 border-rose-500 shadow-md',
    },
    violet: {
      iconColor: isDark ? 'text-violet-400' : 'text-violet-600',
      iconBg: isDark ? 'bg-violet-500/15' : 'bg-violet-50',
      badge: isDark ? 'bg-violet-500/10 text-violet-400 border-violet-500/20' : 'bg-violet-50 text-violet-700 border-violet-200',
      activeRing: isDark ? 'ring-2 ring-violet-400 border-violet-400/80 shadow-[0_0_15px_rgba(139,92,246,0.25)]' : 'ring-2 ring-violet-500 border-violet-500 shadow-md',
    },
    cyan: {
      iconColor: isDark ? 'text-cyan-400' : 'text-cyan-600',
      iconBg: isDark ? 'bg-cyan-500/15' : 'bg-cyan-50',
      badge: isDark ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' : 'bg-cyan-50 text-cyan-700 border-cyan-200',
      activeRing: isDark ? 'ring-2 ring-cyan-400 border-cyan-400/80 shadow-[0_0_15px_rgba(6,182,212,0.25)]' : 'ring-2 ring-cyan-500 border-cyan-500 shadow-md',
    },
  }[colorScheme] || {
    iconColor: isDark ? 'text-slate-300' : 'text-slate-700',
    iconBg: isDark ? 'bg-slate-800' : 'bg-slate-100',
    badge: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
    activeRing: 'ring-2 ring-slate-400 border-slate-400 shadow-md',
  };

  const isClickable = typeof onClick === 'function';

  return (
    <div
      onClick={onClick}
      onKeyDown={(e) => {
        if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      aria-label={isClickable ? `View details for ${label}` : undefined}
      className={`rounded-2xl border ${border} ${bgCard} p-5 transition-all text-left w-full select-none group ${
        isClickable
          ? 'cursor-pointer hover:scale-[1.02] hover:border-emerald-500/40 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-emerald-400/30'
          : 'hover:scale-[1.01]'
      } ${active ? colorStyles.activeRing : ''}`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className={`text-xs font-semibold uppercase tracking-wider ${textMuted}`}>
          {label}
        </span>
        {Icon && (
          <div className={`rounded-xl p-2.5 ${colorStyles.iconBg} ${colorStyles.iconColor} transition-transform group-hover:scale-110`}>
            <Icon size={20} />
          </div>
        )}
      </div>

      <div className="mt-3">
        {loading ? (
          <div className="h-8 w-24 animate-pulse rounded bg-slate-700/30" />
        ) : (
          <p className={`text-2xl lg:text-3xl font-extrabold tracking-tight ${textPrimary}`}>
            {typeof value === 'number' ? value.toLocaleString() : value ?? '0'}
          </p>
        )}
      </div>

      {sublabel && (
        <p className={`mt-1.5 text-xs font-medium ${textMuted} flex items-center justify-between gap-1.5`}>
          <span>{sublabel}</span>
          {isClickable && (
            <span
              className={`text-[10px] font-semibold flex items-center transition ${
                active
                  ? 'text-cyan-400 font-bold opacity-100'
                  : 'text-emerald-400 opacity-70 group-hover:opacity-100'
              }`}
            >
              {active ? 'Active Filter ✕' : 'Details →'}
            </span>
          )}
        </p>
      )}
    </div>
  );
}

// ── Risk & Category Badges ──────────────────────────────────────────────────

export function RiskBadge({ category, score }) {
  const { isDark } = useAdminTheme();
  if (!category && typeof score !== 'number') return null;

  // CyberShield threshold: 0–29 Low Risk, 30–59 Suspicious, 60–100 High Risk
  const isHigh =
    (typeof score === 'number' && score >= 60) ||
    category?.toLowerCase().includes('high');

  const isSuspicious =
    !isHigh &&
    ((typeof score === 'number' && score >= 30) ||
      category?.toLowerCase().includes('suspicious') ||
      category?.toLowerCase().includes('moderate'));

  let badgeStyle = isDark
    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
    : 'bg-emerald-50 text-emerald-700 border-emerald-300';
  let Icon = ShieldCheck;

  if (isHigh) {
    badgeStyle = isDark
      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
      : 'bg-rose-50 text-rose-700 border-rose-300';
    Icon = ShieldAlert;
  } else if (isSuspicious) {
    badgeStyle = isDark
      ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
      : 'bg-amber-50 text-amber-700 border-amber-300';
    Icon = Shield;
  }

  const label =
    category ?? (isHigh ? 'High Risk' : isSuspicious ? 'Suspicious' : 'Low Risk');

  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeStyle}`}>
      <Icon size={12} className="shrink-0" />
      {label}
      {typeof score === 'number' && (
        <span className="font-mono ml-0.5 opacity-90">({score})</span>
      )}
    </span>
  );
}

export function ScanTypeBadge({ scanType }) {
  const { isDark } = useAdminTheme();
  const typeMap = {
    url: { label: 'URL', icon: LinkIcon, color: isDark ? 'text-cyan-400 bg-cyan-400/10 border-cyan-400/20' : 'text-cyan-700 bg-cyan-50 border-cyan-200' },
    sms: { label: 'SMS', icon: MessageSquareText, color: isDark ? 'text-violet-400 bg-violet-400/10 border-violet-400/20' : 'text-violet-700 bg-violet-50 border-violet-200' },
    email: { label: 'Email', icon: Mail, color: isDark ? 'text-amber-400 bg-amber-400/10 border-amber-400/20' : 'text-amber-700 bg-amber-50 border-amber-200' },
    upi: { label: 'UPI', icon: CreditCard, color: isDark ? 'text-rose-400 bg-rose-400/10 border-rose-400/20' : 'text-rose-700 bg-rose-50 border-rose-200' },
  };

  const item = typeMap[scanType] ?? {
    label: scanType ?? 'Unknown',
    icon: ScanSearch,
    color: isDark ? 'text-slate-400 bg-slate-800 border-slate-700' : 'text-slate-600 bg-slate-100 border-slate-200',
  };
  const Icon = item.icon;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium border ${item.color}`}>
      <Icon size={13} className="shrink-0" />
      {item.label}
    </span>
  );
}

export function RoleBadge({ role }) {
  const { isDark } = useAdminTheme();
  const isAdmin = role === 'admin';

  const style = isAdmin
    ? isDark
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
      : 'bg-rose-50 text-rose-700 border-rose-200'
    : isDark
    ? 'bg-slate-800 text-slate-300 border-slate-700'
    : 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${style}`}>
      {isAdmin ? 'Administrator' : 'Standard User'}
    </span>
  );
}

// ── Loading Skeleton ────────────────────────────────────────────────────────

export function AdminLoadingSkeleton({ rows = 4, type = 'table' }) {
  const { isDark, border, bgCard } = useAdminTheme();
  const pulseBg = isDark ? 'bg-slate-800/60' : 'bg-slate-200';

  if (type === 'cards') {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className={`rounded-2xl border ${border} ${bgCard} p-5 animate-pulse`}>
            <div className={`h-4 w-20 rounded ${pulseBg} mb-3`} />
            <div className={`h-8 w-16 rounded ${pulseBg} mb-2`} />
            <div className={`h-3 w-28 rounded ${pulseBg}`} />
          </div>
        ))}
      </div>
    );
  }

  if (type === 'chart') {
    return (
      <div className={`rounded-2xl border ${border} ${bgCard} p-6 animate-pulse`}>
        <div className={`h-5 w-44 rounded ${pulseBg} mb-4`} />
        <div className={`h-64 w-full rounded-xl ${pulseBg}`} />
      </div>
    );
  }

  return (
    <div className={`rounded-2xl border ${border} ${bgCard} p-5 space-y-4 animate-pulse`}>
      <div className={`h-5 w-36 rounded ${pulseBg}`} />
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className={`h-11 w-full rounded-xl ${pulseBg}`} />
        ))}
      </div>
    </div>
  );
}

// ── Error State with Retry ──────────────────────────────────────────────────

export function AdminErrorState({ error, onRetry }) {
  const { isDark } = useAdminTheme();
  const message = error?.message ?? 'An unexpected error occurred while loading administrative data.';
  const is503 = error?.status === 503 || error?.isDbUnavailable;
  const is403 = error?.status === 403 || error?.isForbidden;

  const title = is503
    ? 'Database Temporarily Unavailable (HTTP 503)'
    : is403
    ? 'Access Denied (HTTP 403)'
    : 'Administrative Service Error';

  return (
    <div
      role="alert"
      className={`rounded-2xl border p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
        isDark
          ? 'bg-rose-950/30 border-rose-500/30 text-rose-200'
          : 'bg-rose-50 border-rose-200 text-rose-900'
      }`}
    >
      <div className="flex items-start gap-3.5">
        <div className={`rounded-xl p-2.5 shrink-0 ${isDark ? 'bg-rose-500/20 text-rose-400' : 'bg-rose-100 text-rose-600'}`}>
          <AlertTriangle size={22} />
        </div>
        <div>
          <h4 className="font-semibold text-sm">{title}</h4>
          <p className="text-xs mt-1 opacity-90">{message}</p>
          {error?.status && (
            <span className="inline-block mt-2 font-mono text-[11px] px-2 py-0.5 rounded bg-black/20">
              HTTP {error.status}
            </span>
          )}
        </div>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition shrink-0 ${
            isDark
              ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40'
              : 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm'
          }`}
        >
          <RotateCcw size={14} />
          Retry Request
        </button>
      )}
    </div>
  );
}

// ── Empty State ─────────────────────────────────────────────────────────────

export function AdminEmptyState({
  title = 'No records found',
  description = 'No matching data was returned for your current query or filters.',
  action,
}) {
  const { textMuted, textPrimary, isDark } = useAdminTheme();

  return (
    <div className="py-12 px-4 flex flex-col items-center justify-center text-center">
      <div className={`rounded-2xl p-4 mb-3 ${isDark ? 'bg-slate-800/50 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>
        <Inbox size={32} />
      </div>
      <h4 className={`text-base font-semibold ${textPrimary}`}>{title}</h4>
      <p className={`text-xs max-w-sm mt-1 mb-4 ${textMuted}`}>{description}</p>
      {action}
    </div>
  );
}

// ── Accessible Pagination ───────────────────────────────────────────────────

export function AdminPagination({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  limit = 20,
  onPageChange,
  loading = false,
}) {
  const { isDark, border, textPrimary, textMuted } = useAdminTheme();

  if (totalPages <= 1 && totalItems <= limit) {
    return (
      <div className="mt-4 flex items-center justify-between text-xs px-2 text-slate-500">
        <span>Showing {totalItems} total records</span>
        <span>Page 1 of 1</span>
      </div>
    );
  }

  const startIdx = Math.min((currentPage - 1) * limit + 1, totalItems);
  const endIdx = Math.min(currentPage * limit, totalItems);

  return (
    <div className={`mt-5 pt-4 border-t ${border} flex flex-col sm:flex-row items-center justify-between gap-3 text-xs`}>
      <span className={textMuted}>
        Showing <span className={`font-semibold ${textPrimary}`}>{startIdx}</span> to{' '}
        <span className={`font-semibold ${textPrimary}`}>{endIdx}</span> of{' '}
        <span className={`font-semibold ${textPrimary}`}>{totalItems}</span> records
      </span>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1 || loading}
          onClick={() => onPageChange(currentPage - 1)}
          className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${
            isDark
              ? 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} />
          <span>Prev</span>
        </button>

        <span className={`px-2.5 py-1 font-semibold ${textPrimary}`}>
          {currentPage} / {Math.max(1, totalPages)}
        </span>

        <button
          type="button"
          disabled={currentPage >= totalPages || loading}
          onClick={() => onPageChange(currentPage + 1)}
          className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${
            isDark
              ? 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
          aria-label="Next page"
        >
          <span>Next</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

