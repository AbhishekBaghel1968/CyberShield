/**
 * CyberShield Phase 2 — AnalysisResult Component
 *
 * Renders the output of analysisEngine.js functions.
 * Accepts a `result` prop and an `onReset` callback.
 * Preserves the existing dark-navy / cyan design language.
 */

import {
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion,
  Info,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { useState } from 'react';

// ---------------------------------------------------------------------------
// Score gauge (arc SVG)
// ---------------------------------------------------------------------------

function ScoreGauge({ score, category }) {
  const radius = 52;
  const circumference = Math.PI * radius; // half circle
  const filled = (score / 100) * circumference;

  const arcColor =
    category === 'High Risk Indicators'
      ? '#f43f5e'  // rose-500
      : category === 'Suspicious'
      ? '#f59e0b'  // amber-500
      : '#22d3ee'; // cyan-400

  const bgColor = '#1e293b'; // slate-800

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <svg width="130" height="72" viewBox="0 0 130 72" aria-hidden="true">
        {/* Background arc */}
        <path
          d="M 9 65 A 52 52 0 0 1 121 65"
          fill="none"
          stroke={bgColor}
          strokeWidth="10"
          strokeLinecap="round"
        />
        {/* Filled arc */}
        <path
          d="M 9 65 A 52 52 0 0 1 121 65"
          fill="none"
          stroke={arcColor}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          style={{ transition: 'stroke-dasharray 0.8s ease' }}
        />
        {/* Score text */}
        <text
          x="65"
          y="58"
          textAnchor="middle"
          fill="white"
          fontSize="22"
          fontWeight="800"
          fontFamily="inherit"
        >
          {score}
        </text>
      </svg>
      <span className="text-[11px] font-mono text-slate-500 -mt-1">/ 100</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Category badge
// ---------------------------------------------------------------------------

function CategoryBadge({ category }) {
  if (category === 'High Risk Indicators') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-300">
        <ShieldAlert size={13} />
        High Risk Indicators
      </span>
    );
  }
  if (category === 'Suspicious') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
        <ShieldQuestion size={13} />
        Suspicious
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/15 px-3 py-1 text-xs font-semibold text-cyan-300">
      <ShieldCheck size={13} />
      Low Risk Indicators
    </span>
  );
}

// ---------------------------------------------------------------------------
// Individual indicator row
// ---------------------------------------------------------------------------

function IndicatorRow({ indicator }) {
  const [open, setOpen] = useState(false);

  const weightColor =
    indicator.weight >= 25
      ? 'text-rose-400 bg-rose-500/10'
      : indicator.weight >= 15
      ? 'text-amber-400 bg-amber-500/10'
      : 'text-slate-400 bg-slate-700/40';

  return (
    <li className="rounded-xl border border-slate-800 bg-slate-900/40 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-800/40"
        aria-expanded={open}
      >
        <AlertTriangle size={14} className="shrink-0 text-rose-400" />
        <span className="flex-1 text-xs font-medium text-slate-200">{indicator.label}</span>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${weightColor}`}
          title="Rule weight"
        >
          +{indicator.weight}
        </span>
        {open ? (
          <ChevronUp size={13} className="shrink-0 text-slate-500" />
        ) : (
          <ChevronDown size={13} className="shrink-0 text-slate-500" />
        )}
      </button>
      {open && (
        <div className="border-t border-slate-800 px-4 pb-3 pt-2 text-xs leading-relaxed text-slate-400">
          {indicator.explanation}
        </div>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Next steps list
// ---------------------------------------------------------------------------

function NextSteps({ steps }) {
  if (!steps || steps.length === 0) return null;
  return (
    <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
      <p className="mb-2 text-xs font-semibold text-cyan-300">Recommended next steps</p>
      <ul className="space-y-1.5">
        {steps.map((step, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-slate-300">
            <ArrowRight size={12} className="mt-0.5 shrink-0 text-cyan-500" />
            {step}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Disclaimer box
// ---------------------------------------------------------------------------

function Disclaimer({ text }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-xl border border-slate-700/50 bg-slate-900/30 p-3">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center gap-2 text-left"
      >
        <Info size={12} className="shrink-0 text-slate-500" />
        <span className="flex-1 text-[11px] font-medium text-slate-400">
          Analysis limitations &amp; disclaimer
        </span>
        {expanded ? (
          <ChevronUp size={12} className="shrink-0 text-slate-500" />
        ) : (
          <ChevronDown size={12} className="shrink-0 text-slate-500" />
        )}
      </button>
      {expanded && (
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{text}</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main exported component
// ---------------------------------------------------------------------------

/**
 * @param {{ result: import('../engine/analysisEngine').AnalysisResult, onReset: () => void }} props
 */
export default function AnalysisResult({ result, onReset }) {
  if (!result) return null;

  const { score, category, indicators, noRulesMatched, nextSteps, disclaimer } = result;

  const scoreBarColor =
    category === 'High Risk Indicators'
      ? 'bg-rose-500'
      : category === 'Suspicious'
      ? 'bg-amber-500'
      : 'bg-cyan-400';

  const headerBorderColor =
    category === 'High Risk Indicators'
      ? 'border-rose-500/30'
      : category === 'Suspicious'
      ? 'border-amber-500/30'
      : 'border-cyan-500/30';

  const headerBg =
    category === 'High Risk Indicators'
      ? 'bg-rose-500/5'
      : category === 'Suspicious'
      ? 'bg-amber-500/5'
      : 'bg-cyan-500/5';

  return (
    <div
      role="region"
      aria-label="Analysis Result"
      className="mt-6 space-y-4 animate-in fade-in duration-300"
    >
      {/* Score header card */}
      <div className={`rounded-2xl border ${headerBorderColor} ${headerBg} p-5`}>
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          {/* Gauge */}
          <div className="shrink-0">
            <ScoreGauge score={score} category={category} />
          </div>

          {/* Labels */}
          <div className="flex-1 text-center sm:text-left">
            <div className="mb-2">
              <CategoryBadge category={category} />
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {indicators.length > 0
                ? `${indicators.length} warning indicator${indicators.length !== 1 ? 's' : ''} matched. See details below.`
                : noRulesMatched
                ? 'No configured indicator rules matched this input.'
                : 'No warning indicators were detected by the current rule set.'}
            </p>
            {/* Score bar */}
            <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800">
              <div
                className={`h-1.5 rounded-full transition-all duration-700 ${scoreBarColor}`}
                style={{ width: `${score}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-600">
              <span>0 — Low</span>
              <span>30 — Suspicious</span>
              <span>60 — High →</span>
            </div>
          </div>
        </div>
      </div>

      {/* No-rules notice */}
      {noRulesMatched && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-xs text-emerald-300">
          <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
          <span>
            No configured warning indicators were detected in this input. This does{' '}
            <strong>not</strong> guarantee the content is safe — novel or targeted
            attacks may not match any known pattern.
          </span>
        </div>
      )}

      {/* Indicators list */}
      {indicators.length > 0 && (
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Matched indicators ({indicators.length})
          </p>
          <ul className="space-y-2">
            {indicators.map((ind) => (
              <IndicatorRow key={ind.id} indicator={ind} />
            ))}
          </ul>
        </div>
      )}

      {/* Next steps */}
      <NextSteps steps={nextSteps} />

      {/* Disclaimer */}
      <Disclaimer text={disclaimer} />

      {/* Reset action */}
      <button
        type="button"
        onClick={onReset}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
      >
        <RotateCcw size={15} />
        New Analysis
      </button>
    </div>
  );
}
