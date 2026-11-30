/**
 * CyberShield Phase 2 — AnalysisResult Component
 *
 * Renders the output of analysisEngine.js functions.
 * Accepts a `result` prop and an `onReset` callback.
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
      ? '#A62626'
      : category === 'Suspicious'
      ? '#9A5B13'
      : '#1F5E4B';

  const bgColor = '#E2E4E9';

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
          fill="#1A202C"
          fontSize="22"
          fontWeight="800"
          fontFamily="inherit"
        >
          {score}
        </text>
      </svg>
      <span className="text-[11px] font-mono text-[#6B7280] -mt-1">/ 100</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Category badge
// ---------------------------------------------------------------------------

function CategoryBadge({ category }) {
  if (category === 'High Risk Indicators') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#EFC5C5] bg-[#FDF2F2] px-2.5 py-1 text-xs font-semibold text-[#A62626]">
        <ShieldAlert size={13} />
        High Risk Indicators
      </span>
    );
  }
  if (category === 'Suspicious') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#EED7B4] bg-[#FDF6EC] px-2.5 py-1 text-xs font-semibold text-[#9A5B13]">
        <ShieldQuestion size={13} />
        Suspicious
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#C6E2D1] bg-[#EEF7F1] px-2.5 py-1 text-xs font-semibold text-[#1F6E43]">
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
      ? 'text-[#A62626] bg-[#FDF2F2] border border-[#EFC5C5]'
      : indicator.weight >= 15
      ? 'text-[#9A5B13] bg-[#FDF6EC] border border-[#EED7B4]'
      : 'text-[#4A5568] bg-[#F3F2EE] border border-[#E2E4E9]';

  return (
    <li className="rounded-lg border border-[#E2E4E9] bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FAF9F6]"
        aria-expanded={open}
      >
        <AlertTriangle size={14} className="shrink-0 text-[#A62626]" />
        <span className="flex-1 text-xs font-medium text-[#1A202C]">{indicator.label}</span>
        <span
          className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold tabular-nums ${weightColor}`}
          title="Rule weight"
        >
          +{indicator.weight}
        </span>
        {open ? (
          <ChevronUp size={13} className="shrink-0 text-[#6B7280]" />
        ) : (
          <ChevronDown size={13} className="shrink-0 text-[#6B7280]" />
        )}
      </button>
      {open && (
        <div className="border-t border-[#E2E4E9] bg-[#FAF9F6] px-4 pb-3 pt-2 text-xs leading-relaxed text-[#4A5568]">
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
    <div className="rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] p-4">
      <p className="mb-2 text-xs font-semibold text-[#1F5E4B]">Recommended next steps</p>
      <ul className="space-y-1.5">
        {steps.map((step, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-[#1A202C]">
            <ArrowRight size={12} className="mt-0.5 shrink-0 text-[#1F5E4B]" />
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
    <div className="rounded-lg border border-[#E2E4E9] bg-[#F3F2EE] p-3">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center gap-2 text-left"
      >
        <Info size={12} className="shrink-0 text-[#6B7280]" />
        <span className="flex-1 text-[11px] font-medium text-[#4A5568]">
          Analysis limitations &amp; disclaimer
        </span>
        {expanded ? (
          <ChevronUp size={12} className="shrink-0 text-[#6B7280]" />
        ) : (
          <ChevronDown size={12} className="shrink-0 text-[#6B7280]" />
        )}
      </button>
      {expanded && (
        <p className="mt-2 text-[11px] leading-relaxed text-[#6B7280]">{text}</p>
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
      ? 'bg-[#A62626]'
      : category === 'Suspicious'
      ? 'bg-[#9A5B13]'
      : 'bg-[#1F5E4B]';

  const headerBorderColor =
    category === 'High Risk Indicators'
      ? 'border-[#EFC5C5]'
      : category === 'Suspicious'
      ? 'border-[#EED7B4]'
      : 'border-[#C5DDD5]';

  const headerBg =
    category === 'High Risk Indicators'
      ? 'bg-[#FDF2F2]'
      : category === 'Suspicious'
      ? 'bg-[#FDF6EC]'
      : 'bg-[#ECF4F1]';

  return (
    <div
      role="region"
      aria-label="Analysis Result"
      className="mt-6 space-y-4"
    >
      {/* Score header card */}
      <div className={`rounded-lg border ${headerBorderColor} ${headerBg} p-5`}>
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
            <p className="text-xs text-[#4A5568] leading-relaxed">
              {indicators.length > 0
                ? `${indicators.length} warning indicator${indicators.length !== 1 ? 's' : ''} matched. See details below.`
                : noRulesMatched
                ? 'No configured indicator rules matched this input.'
                : 'No warning indicators were detected by the current rule set.'}
            </p>
            {/* Score bar */}
            <div className="mt-3 h-1.5 w-full rounded-sm bg-[#E2E4E9]">
              <div
                className={`h-1.5 rounded-sm transition-all duration-700 ${scoreBarColor}`}
                style={{ width: `${score}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-[#6B7280]">
              <span>0 — Low</span>
              <span>30 — Suspicious</span>
              <span>60 — High →</span>
            </div>
          </div>
        </div>
      </div>

      {/* No-rules notice */}
      {noRulesMatched && (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#C6E2D1] bg-[#EEF7F1] px-4 py-3 text-xs text-[#1F6E43]">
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
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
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
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#CBD0D8] bg-white px-4 py-2.5 text-sm font-medium text-[#1A202C] transition-colors hover:bg-[#F3F2EE]"
      >
        <RotateCcw size={15} />
        New Analysis
      </button>
    </div>
  );
}
