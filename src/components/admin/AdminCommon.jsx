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
  const { bgCard, border, textPrimary } = useAdminTheme();

  return (
    <div className={`rounded-lg border ${border} ${bgCard} p-5 lg:p-6 transition-colors ${className}`}>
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
      iconColor: isDark ? 'text-[#72A894]' : 'text-[#1F5E4B]',
      iconBg: isDark ? 'bg-[#1F5E4B]/20' : 'bg-[#ECF4F1]',
      badge: isDark ? 'bg-[#1F5E4B]/20 text-[#84B8A5] border-[#2F6E59]' : 'bg-[#EEF7F1] text-[#1F6E43] border-[#C6E2D1]',
      activeRing: isDark ? 'ring-1 ring-[#72A894] border-[#72A894]' : 'ring-1 ring-[#1F5E4B] border-[#1F5E4B]',
    },
    blue: {
      iconColor: isDark ? 'text-[#89A5C7]' : 'text-[#2B4C7E]',
      iconBg: isDark ? 'bg-[#2B4C7E]/25' : 'bg-[#EEF3F9]',
      badge: isDark ? 'bg-[#2B4C7E]/20 text-[#9AB3D1] border-[#3B5E94]' : 'bg-[#EEF3F9] text-[#2B4C7E] border-[#C8D7EA]',
      activeRing: isDark ? 'ring-1 ring-[#89A5C7] border-[#89A5C7]' : 'ring-1 ring-[#2B4C7E] border-[#2B4C7E]',
    },
    amber: {
      iconColor: isDark ? 'text-[#D69D52]' : 'text-[#9A5B13]',
      iconBg: isDark ? 'bg-[#9A5B13]/20' : 'bg-[#FDF6EC]',
      badge: isDark ? 'bg-[#9A5B13]/20 text-[#E0AF6F] border-[#8A5415]' : 'bg-[#FDF6EC] text-[#9A5B13] border-[#EED7B4]',
      activeRing: isDark ? 'ring-1 ring-[#D69D52] border-[#D69D52]' : 'ring-1 ring-[#9A5B13] border-[#9A5B13]',
    },
    rose: {
      iconColor: isDark ? 'text-[#DF7A7A]' : 'text-[#A62626]',
      iconBg: isDark ? 'bg-[#A62626]/20' : 'bg-[#FDF2F2]',
      badge: isDark ? 'bg-[#A62626]/20 text-[#E59292] border-[#8C2828]' : 'bg-[#FDF2F2] text-[#A62626] border-[#EFC5C5]',
      activeRing: isDark ? 'ring-1 ring-[#DF7A7A] border-[#DF7A7A]' : 'ring-1 ring-[#A62626] border-[#A62626]',
    },
    violet: {
      iconColor: isDark ? 'text-[#89A5C7]' : 'text-[#2B4C7E]',
      iconBg: isDark ? 'bg-[#2B4C7E]/25' : 'bg-[#EEF3F9]',
      badge: isDark ? 'bg-[#2B4C7E]/20 text-[#9AB3D1] border-[#3B5E94]' : 'bg-[#EEF3F9] text-[#2B4C7E] border-[#C8D7EA]',
      activeRing: isDark ? 'ring-1 ring-[#89A5C7] border-[#89A5C7]' : 'ring-1 ring-[#2B4C7E] border-[#2B4C7E]',
    },
    cyan: {
      iconColor: isDark ? 'text-[#72A894]' : 'text-[#1F5E4B]',
      iconBg: isDark ? 'bg-[#1F5E4B]/20' : 'bg-[#ECF4F1]',
      badge: isDark ? 'bg-[#1F5E4B]/20 text-[#84B8A5] border-[#2F6E59]' : 'bg-[#ECF4F1] text-[#1F5E4B] border-[#C5DDD5]',
      activeRing: isDark ? 'ring-1 ring-[#72A894] border-[#72A894]' : 'ring-1 ring-[#1F5E4B] border-[#1F5E4B]',
    },
  }[colorScheme] || {
    iconColor: isDark ? 'text-[#CBD5E1]' : 'text-[#4A5568]',
    iconBg: isDark ? 'bg-[#22262C]' : 'bg-[#F3F2EE]',
    badge: isDark ? 'bg-[#22262C] text-[#CBD5E1] border-[#32363F]' : 'bg-[#F3F2EE] text-[#4A5568] border-[#E2E4E9]',
    activeRing: isDark ? 'ring-1 ring-[#9CA3AF] border-[#9CA3AF]' : 'ring-1 ring-[#CBD0D8] border-[#CBD0D8]',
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
      className={`rounded-lg border ${border} ${bgCard} p-5 transition-colors text-left w-full select-none group ${
        isClickable
          ? 'cursor-pointer hover:border-[#1F5E4B]/50 focus:outline-none focus:ring-2 focus:ring-[#1F5E4B]/20'
          : ''
      } ${active ? colorStyles.activeRing : ''}`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className={`text-xs font-semibold uppercase tracking-wider ${textMuted}`}>
          {label}
        </span>
        {Icon && (
          <div className={`rounded-md border ${border} p-2 ${colorStyles.iconBg} ${colorStyles.iconColor}`}>
            <Icon size={18} />
          </div>
        )}
      </div>

      <div className="mt-3">
        {loading ? (
          <div className={`h-8 w-24 rounded ${isDark ? 'bg-[#2A2E35]' : 'bg-[#ECEEF2]'}`} />
        ) : (
          <p className={`text-2xl lg:text-3xl font-bold tracking-tight ${textPrimary}`}>
            {typeof value === 'number' ? value.toLocaleString() : value ?? '0'}
          </p>
        )}
      </div>

      {sublabel && (
        <p className={`mt-1.5 text-xs font-medium ${textMuted} flex items-center justify-between gap-1.5`}>
          <span>{sublabel}</span>
          {isClickable && (
            <span
              className={`text-[10px] font-semibold flex items-center transition-colors ${
                active
                  ? isDark ? 'text-[#84B8A5] opacity-100' : 'text-[#1F5E4B] opacity-100'
                  : isDark ? 'text-[#72A894] opacity-80 group-hover:opacity-100' : 'text-[#1F5E4B] opacity-80 group-hover:opacity-100'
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
    ? 'bg-[#1F5E4B]/20 text-[#84B8A5] border-[#2F6E59]'
    : 'bg-[#EEF7F1] text-[#1F6E43] border-[#C6E2D1]';
  let Icon = ShieldCheck;

  if (isHigh) {
    badgeStyle = isDark
      ? 'bg-[#A62626]/20 text-[#E59292] border-[#8C2828]'
      : 'bg-[#FDF2F2] text-[#A62626] border-[#EFC5C5]';
    Icon = ShieldAlert;
  } else if (isSuspicious) {
    badgeStyle = isDark
      ? 'bg-[#9A5B13]/20 text-[#E0AF6F] border-[#8A5415]'
      : 'bg-[#FDF6EC] text-[#9A5B13] border-[#EED7B4]';
    Icon = Shield;
  }

  const label =
    category ?? (isHigh ? 'High Risk' : isSuspicious ? 'Suspicious' : 'Low Risk');

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold border ${badgeStyle}`}>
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
    url: { label: 'URL', icon: LinkIcon, color: isDark ? 'text-[#84B8A5] bg-[#1F5E4B]/20 border-[#2F6E59]' : 'text-[#1F5E4B] bg-[#ECF4F1] border-[#C5DDD5]' },
    sms: { label: 'SMS', icon: MessageSquareText, color: isDark ? 'text-[#9AB3D1] bg-[#2B4C7E]/20 border-[#3B5E94]' : 'text-[#2B4C7E] bg-[#EEF3F9] border-[#C8D7EA]' },
    email: { label: 'Email', icon: Mail, color: isDark ? 'text-[#E0AF6F] bg-[#9A5B13]/20 border-[#8A5415]' : 'text-[#9A5B13] bg-[#FDF6EC] border-[#EED7B4]' },
    upi: { label: 'UPI', icon: CreditCard, color: isDark ? 'text-[#E59292] bg-[#A62626]/20 border-[#8C2828]' : 'text-[#A62626] bg-[#FDF2F2] border-[#EFC5C5]' },
  };

  const item = typeMap[scanType] ?? {
    label: scanType ?? 'Unknown',
    icon: ScanSearch,
    color: isDark ? 'text-[#9CA3AF] bg-[#22262C] border-[#2A2E35]' : 'text-[#4A5568] bg-[#F3F2EE] border-[#E2E4E9]',
  };
  const Icon = item.icon;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-medium border ${item.color}`}>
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
      ? 'bg-[#A62626]/20 text-[#E59292] border-[#8C2828]'
      : 'bg-[#FDF2F2] text-[#A62626] border-[#EFC5C5]'
    : isDark
    ? 'bg-[#22262C] text-[#CBD5E1] border-[#2A2E35]'
    : 'bg-[#F3F2EE] text-[#4A5568] border-[#E2E4E9]';

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${style}`}>
      {isAdmin ? 'Administrator' : 'Standard User'}
    </span>
  );
}

// ── Loading Skeleton ────────────────────────────────────────────────────────

export function AdminLoadingSkeleton({ rows = 4, type = 'table' }) {
  const { isDark, border, bgCard } = useAdminTheme();
  const pulseBg = isDark ? 'bg-[#2A2E35]' : 'bg-[#ECEEF2]';

  if (type === 'cards') {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className={`rounded-lg border ${border} ${bgCard} p-5`}>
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
      <div className={`rounded-lg border ${border} ${bgCard} p-6`}>
        <div className={`h-5 w-44 rounded ${pulseBg} mb-4`} />
        <div className={`h-64 w-full rounded-md ${pulseBg}`} />
      </div>
    );
  }

  return (
    <div className={`rounded-lg border ${border} ${bgCard} p-5 space-y-4`}>
      <div className={`h-5 w-36 rounded ${pulseBg}`} />
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className={`h-11 w-full rounded-md ${pulseBg}`} />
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
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
            isDark
              ? 'bg-[#A62626]/20 hover:bg-[#A62626]/30 text-[#E59292] border border-[#8C2828]'
              : 'bg-[#A62626] hover:bg-[#8E1F1F] text-white'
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
      <div className={`rounded-lg p-4 mb-3 ${isDark ? 'bg-[#22262C] text-[#9CA3AF]' : 'bg-[#F3F2EE] text-[#6B7280]'}`}>
        <Inbox size={30} />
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
      <div className={`mt-4 flex items-center justify-between text-xs px-2 ${textMuted}`}>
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
          className={`flex items-center gap-1 px-3 py-1.5 rounded-md border font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
            isDark
              ? 'border-[#2A2E35] bg-[#1B1E23] text-[#CBD5E1] hover:bg-[#22262C]'
              : 'border-[#CBD0D8] bg-white text-[#1A202C] hover:bg-[#F3F2EE]'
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
          className={`flex items-center gap-1 px-3 py-1.5 rounded-md border font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
            isDark
              ? 'border-[#2A2E35] bg-[#1B1E23] text-[#CBD5E1] hover:bg-[#22262C]'
              : 'border-[#CBD0D8] bg-white text-[#1A202C] hover:bg-[#F3F2EE]'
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

