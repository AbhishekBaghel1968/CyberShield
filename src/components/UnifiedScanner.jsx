/**
 * CyberShield — Unified Five-Vector Threat Scanner
 *
 * Security & Privacy Enforcements:
 *  - Requires authenticated session (useAuth): unauthenticated visitors see a
 *    clear Sign In / Register gate and cannot execute scans.
 *  - Requires fresh per-scan GPS permission (`maximumAge: 0`) BEFORE every scan.
 *  - Never reuses persisted auto-consent or cached GPS coordinates across scans.
 *  - Blocks scan execution and scan API calls if GPS permission is denied,
 *    unavailable, timed out, or unsupported (never substitutes Geo-IP).
 *  - Clarifies that Scan Location records the user's scan point only, NOT the
 *    remote fraudster's physical location.
 */

import { useState, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Link as LinkIcon,
  MessageSquareText,
  Mail,
  CreditCard,
  Image as ImageIcon,
  ShieldCheck,
  RotateCcw,
  AlertCircle,
  Sparkles,
  AlertTriangle,
  Upload,
  X,
  Info,
  MapPin,
  LockKeyhole,
  Navigation,
  RefreshCw,
  LogIn,
  UserPlus,
  CheckCircle2,
  Loader2,
  FileWarning,
} from 'lucide-react';
import AnalysisResult from './AnalysisResult.jsx';
import { analyseUrl, analyseSms, analyseEmail, analyseUpi } from '../engine/analysisEngine.js';
import { captureFreshGpsLocation, GPS_STATUS } from '../services/locationService.js';
import { saveScanResult } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';

// ---------------------------------------------------------------------------
// Mandatory Pre-Scan GPS Permission Gate UI
// ---------------------------------------------------------------------------
function GpsPermissionModal({
  scanLabel,
  gpsState,
  onAllowAndContinue,
  onRetry,
  onCancel,
}) {
  const isRequesting = gpsState.phase === 'requesting';
  const isBlocked = gpsState.phase === 'blocked';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gps-gate-title"
      className="rounded-2xl border border-cyan-500/30 bg-[#080d18] p-6 shadow-xl space-y-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`rounded-xl p-2.5 shrink-0 ${
              isBlocked
                ? 'bg-rose-500/15 text-rose-400'
                : 'bg-cyan-400/15 text-cyan-400'
            }`}
          >
            {isBlocked ? <AlertTriangle size={22} /> : <Navigation size={22} />}
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
              <MapPin size={11} /> Mandatory Fresh GPS Verification
            </span>
            <h4 id="gps-gate-title" className="mt-1.5 text-lg font-bold text-white">
              {isBlocked
                ? 'Location Permission Required to Run Scan'
                : `Confirm Location Permission for ${scanLabel}`}
            </h4>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel and return to form"
          className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-slate-600 hover:text-white transition"
        >
          <X size={16} />
        </button>
      </div>

      {/* Transparency Details */}
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-2.5 text-xs text-slate-300">
        <p>
          <strong className="text-white">Why GPS is required:</strong> CyberShield captures a single fresh GPS coordinate snapshot at the moment you run a scan to establish your verified{' '}
          <span className="text-cyan-300 font-medium">Scan Location</span> security log.
        </p>
        <ul className="space-y-1.5 text-slate-400 list-disc pl-4">
          <li>
            Captured strictly on scan submission — zero background or continuous GPS tracking.
          </li>
          <li>
            Stored securely with this scan record in your account and visible only to you and authorized administrators.
          </li>
          <li>
            <strong className="text-slate-200">Important accuracy note:</strong> Scan Location records where your device submitted this check; it does{' '}
            <em>not</em> trace or identify the physical location of the remote fraudster.
          </li>
        </ul>
        <p className="text-[11px] text-slate-400 pt-1">
          Review full details in our{' '}
          <Link to="/privacy-policy" className="text-cyan-400 underline hover:text-cyan-300">
            Privacy Policy
          </Link>
          .
        </p>
      </div>

      {/* Blocked Error Banner with Browser Instructions */}
      {isBlocked && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-2 text-xs text-rose-200"
        >
          <div className="flex items-center gap-2 font-semibold text-rose-300">
            <AlertCircle size={15} className="shrink-0" />
            <span>
              Scan Blocked — GPS Status:{' '}
              {gpsState.status === GPS_STATUS.DENIED
                ? 'Permission Denied'
                : gpsState.status === GPS_STATUS.TIMEOUT
                ? 'Timed Out'
                : gpsState.status === GPS_STATUS.UNSUPPORTED
                ? 'Unsupported Browser/Context'
                : 'Location Unavailable'}
            </span>
          </div>
          <p className="text-rose-200/90 leading-relaxed">{gpsState.error}</p>
          {gpsState.guidance && (
            <p className="text-[11px] text-slate-300 bg-slate-950/60 rounded-lg border border-rose-500/20 px-3 py-2">
              <strong className="text-white">How to fix:</strong> {gpsState.guidance}
            </p>
          )}
          <p className="text-[11px] text-amber-300">
            Scan execution and API saving remain locked until fresh GPS permission succeeds. Geo-IP cannot bypass denied GPS permission.
          </p>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col-reverse sm:flex-row gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={isRequesting}
          className="rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white disabled:opacity-50"
        >
          Cancel / Return
        </button>

        {isBlocked ? (
          <button
            type="button"
            onClick={onRetry}
            disabled={isRequesting}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 shadow-lg shadow-cyan-400/20 disabled:opacity-60"
          >
            <RefreshCw size={16} />
            Retry Permission
          </button>
        ) : (
          <button
            type="button"
            onClick={onAllowAndContinue}
            disabled={isRequesting}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 shadow-lg shadow-cyan-400/20 disabled:opacity-60"
          >
            {isRequesting ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Acquiring Fresh GPS…
              </>
            ) : (
              <>
                <Navigation size={16} />
                Allow Location & Continue
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Verified Scan Location Summary Card (shown beside Result)
// ---------------------------------------------------------------------------
function ScanLocationSummaryCard({ location, persistenceState, savedScanId }) {
  if (!location) return null;

  return (
    <div className="mt-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-xs space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
          <CheckCircle2 size={14} /> Verified Scan Location Recorded (Device GPS)
        </span>
        <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 font-mono text-[10px] text-emerald-200">
          Source: GPS · Fresh Capture
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-3 text-[11px] text-slate-300">
        <div>
          <span className="text-slate-500 block">Coordinates</span>
          <span className="font-mono text-white">
            {Number(location.latitude).toFixed(5)}, {Number(location.longitude).toFixed(5)}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Accuracy</span>
          <span className="text-white">
            {location.accuracy != null ? `±${Math.round(location.accuracy)} meters` : 'Device GPS'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">Captured At</span>
          <span className="text-white">
            {location.capturedAt ? new Date(location.capturedAt).toLocaleString() : 'Just now'}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-emerald-500/15 text-[11px]">
        <span className="text-slate-400">
          Note: This is your device&apos;s Scan Location, not the remote scammer&apos;s location.
          {persistenceState === 'error' && (
            <span className="ml-2 text-amber-300">
              (Result displayed locally; history sync failed.)
            </span>
          )}
        </span>
        {savedScanId && (
          <Link
            to={`/dashboard?tab=incidents&scanId=${savedScanId}`}
            className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:text-cyan-200 underline"
          >
            <FileWarning size={12} /> Report Fraud Incident Separately
          </Link>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared field components
// ---------------------------------------------------------------------------
function FieldError({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-400">
      <AlertCircle size={13} />
      {message}
    </p>
  );
}

function FieldLabel({ htmlFor, children, required }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-sm font-medium text-slate-200">
      {children}
      {required && <span className="ml-0.5 text-cyan-400"> *</span>}
    </label>
  );
}

function inputClass(hasError) {
  return `w-full rounded-xl border bg-[#080d18] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 transition ${
    hasError
      ? 'border-rose-500/80 focus:border-rose-500 focus:ring-rose-500'
      : 'border-slate-800 focus:border-cyan-400 focus:ring-cyan-400'
  }`;
}

// ---------------------------------------------------------------------------
// TAB: URL Scanner
// ---------------------------------------------------------------------------
function URLScanner({ runWithMandatoryGps }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [resultData, setResultData] = useState(null);

  const SAMPLE = 'http://secure-bank-login-update.xyz/verify?token=abc123&user=admin';

  function validate() {
    if (!url.trim()) return 'URL is required.';
    try {
      const parsed = new URL(url.trim());
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        return 'URL must start with http:// or https://.';
      }
    } catch {
      return 'Please enter a valid URL (e.g., https://example.com).';
    }
    return '';
  }

  function handleSubmit(e) {
    e.preventDefault();
    const err = validate();
    setError(err);
    if (err) return;

    const trimmed = url.trim();
    runWithMandatoryGps({
      scanLabel: 'URL Threat Scan',
      onAuthorized: async (gpsLocation) => {
        const res = analyseUrl(trimmed);
        let savedScanId = null;
        let persistenceState = 'saved';
        try {
          const saved = await saveScanResult({
            scanType: 'url',
            riskScore: res.score,
            riskCategory: res.category,
            indicators: res.indicators,
            inputSummary: trimmed,
            location: gpsLocation,
            requireGps: true,
          });
          savedScanId = saved?.data?.id ?? null;
        } catch {
          persistenceState = 'error';
        }
        setResultData({ res, location: gpsLocation, savedScanId, persistenceState });
      },
    });
  }

  function handleReset() {
    setUrl('');
    setError('');
    setResultData(null);
  }

  if (resultData) {
    return (
      <div>
        <AnalysisResult result={resultData.res} onReset={handleReset} />
        <ScanLocationSummaryCard
          location={resultData.location}
          persistenceState={resultData.persistenceState}
          savedScanId={resultData.savedScanId}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-2">
            <FieldLabel htmlFor="url-input" required>
              Suspicious URL
            </FieldLabel>
            <button
              type="button"
              onClick={() => { setUrl(SAMPLE); setError(''); setResultData(null); }}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-medium text-cyan-300 transition hover:bg-cyan-400/20"
            >
              <Sparkles size={11} /> Load Sample
            </button>
          </div>
          <input
            id="url-input"
            type="url"
            value={url}
            onChange={(e) => { setUrl(e.target.value); if (error) setError(''); }}
            placeholder="https://example.com/verify?token=..."
            className={inputClass(!!error)}
            aria-describedby={error ? 'url-error' : undefined}
          />
          <FieldError message={error} />
          <p className="mt-1.5 text-[11px] text-slate-400">
            Tip: paste the full URL including http:// or https://
          </p>
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 shadow-lg shadow-cyan-400/20"
          >
            <ShieldCheck size={17} /> Analyse URL
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <RotateCcw size={15} /> Reset
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TAB: SMS / WhatsApp Scanner
// ---------------------------------------------------------------------------
function SMSScanner({ runWithMandatoryGps }) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [resultData, setResultData] = useState(null);

  const SAMPLE =
    'Urgent! Your SBI account has been suspended. Verify OTP immediately to avoid permanent block. Click here: http://sbi-verify.net';

  function handleSubmit(e) {
    e.preventDefault();
    if (!message.trim()) {
      setError('Message text is required.');
      return;
    }
    if (message.trim().length < 10) {
      setError('Message must be at least 10 characters.');
      return;
    }
    setError('');
    const trimmed = message.trim();

    runWithMandatoryGps({
      scanLabel: 'SMS / WhatsApp Scan',
      onAuthorized: async (gpsLocation) => {
        const res = analyseSms(trimmed);
        let savedScanId = null;
        let persistenceState = 'saved';
        try {
          const saved = await saveScanResult({
            scanType: 'sms',
            riskScore: res.score,
            riskCategory: res.category,
            indicators: res.indicators,
            inputSummary: trimmed,
            location: gpsLocation,
            requireGps: true,
          });
          savedScanId = saved?.data?.id ?? null;
        } catch {
          persistenceState = 'error';
        }
        setResultData({ res, location: gpsLocation, savedScanId, persistenceState });
      },
    });
  }

  function handleReset() {
    setMessage('');
    setError('');
    setResultData(null);
  }

  if (resultData) {
    return (
      <div>
        <AnalysisResult result={resultData.res} onReset={handleReset} />
        <ScanLocationSummaryCard
          location={resultData.location}
          persistenceState={resultData.persistenceState}
          savedScanId={resultData.savedScanId}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-2">
            <FieldLabel htmlFor="sms-input" required>
              SMS / WhatsApp Message
            </FieldLabel>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400">{message.length} chars</span>
              <button
                type="button"
                onClick={() => { setMessage(SAMPLE); setError(''); setResultData(null); }}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-medium text-cyan-300 transition hover:bg-cyan-400/20"
              >
                <Sparkles size={11} /> Sample
              </button>
            </div>
          </div>
          <textarea
            id="sms-input"
            rows={5}
            value={message}
            onChange={(e) => { setMessage(e.target.value); if (error) setError(''); }}
            placeholder="Paste a suspicious SMS or WhatsApp message here…"
            className={`${inputClass(!!error)} resize-y`}
          />
          <FieldError message={error} />
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 shadow-lg shadow-cyan-400/20"
          >
            <ShieldCheck size={17} /> Analyse Message
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <RotateCcw size={15} /> Reset
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TAB: Email Scanner
// ---------------------------------------------------------------------------
const SAMPLE_EMAIL = {
  sender: 'security-alert@update-bank-access.com',
  subject: 'Urgent Action Required: Account Suspension in 24 Hours',
  body: 'Dear Customer, we identified multiple unverified login attempts. To prevent permanent suspension, click here to verify your OTP immediately. http://fake-bank-portal.net/verify',
};

function EmailScanner({ runWithMandatoryGps }) {
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState({});
  const [resultData, setResultData] = useState(null);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function validate() {
    const errs = {};
    if (!sender.trim()) errs.sender = 'Sender email address is required.';
    else if (!emailRegex.test(sender.trim())) errs.sender = 'Please enter a valid email format.';
    if (!subject.trim()) errs.subject = 'Subject is required.';
    else if (subject.trim().length < 3) errs.subject = 'Subject must be at least 3 characters.';
    if (!body.trim()) errs.body = 'Email body is required.';
    else if (body.trim().length < 10) errs.body = 'Body must be at least 10 characters.';
    return errs;
  }

  function handleSubmit(e) {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const payload = {
      sender: sender.trim(),
      subject: subject.trim(),
      body: body.trim(),
    };

    runWithMandatoryGps({
      scanLabel: 'Email Phishing Scan',
      onAuthorized: async (gpsLocation) => {
        const res = analyseEmail(payload);
        let savedScanId = null;
        let persistenceState = 'saved';
        try {
          const saved = await saveScanResult({
            scanType: 'email',
            riskScore: res.score,
            riskCategory: res.category,
            indicators: res.indicators,
            inputSummary: payload.sender,
            location: gpsLocation,
            requireGps: true,
          });
          savedScanId = saved?.data?.id ?? null;
        } catch {
          persistenceState = 'error';
        }
        setResultData({ res, location: gpsLocation, savedScanId, persistenceState });
      },
    });
  }

  function handleReset() {
    setSender(''); setSubject(''); setBody(''); setErrors({}); setResultData(null);
  }

  function handleSample() {
    setSender(SAMPLE_EMAIL.sender); setSubject(SAMPLE_EMAIL.subject); setBody(SAMPLE_EMAIL.body);
    setErrors({}); setResultData(null);
  }

  if (resultData) {
    return (
      <div>
        <AnalysisResult result={resultData.res} onReset={handleReset} />
        <ScanLocationSummaryCard
          location={resultData.location}
          persistenceState={resultData.persistenceState}
          savedScanId={resultData.savedScanId}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-800">
        <p className="text-xs text-slate-400">
          Evaluates sender, subject, and body locally with explainable heuristics. Only safe metadata is saved.
        </p>
        <button
          type="button"
          onClick={handleSample}
          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:bg-cyan-400/20"
        >
          <Sparkles size={12} /> Load Sample Phishing Email
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <FieldLabel htmlFor="email-sender" required>Sender Email Address</FieldLabel>
          <input
            id="email-sender"
            type="email"
            value={sender}
            onChange={(e) => { setSender(e.target.value); if (errors.sender) setErrors((p) => ({ ...p, sender: null })); }}
            placeholder="e.g., support@secure-banking-alert.com"
            className={inputClass(!!errors.sender)}
          />
          <FieldError message={errors.sender} />
        </div>

        <div>
          <FieldLabel htmlFor="email-subject" required>Email Subject Line</FieldLabel>
          <input
            id="email-subject"
            type="text"
            value={subject}
            onChange={(e) => { setSubject(e.target.value); if (errors.subject) setErrors((p) => ({ ...p, subject: null })); }}
            placeholder="e.g., Action Required: Verify your banking credentials"
            className={inputClass(!!errors.subject)}
          />
          <FieldError message={errors.subject} />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <FieldLabel htmlFor="email-body" required>Email Message Body</FieldLabel>
            <span className="text-[11px] text-slate-400">{body.length} chars</span>
          </div>
          <textarea
            id="email-body"
            rows={5}
            value={body}
            onChange={(e) => { setBody(e.target.value); if (errors.body) setErrors((p) => ({ ...p, body: null })); }}
            placeholder="Paste email body content here…"
            className={`${inputClass(!!errors.body)} resize-y`}
          />
          <FieldError message={errors.body} />
          <p className="mt-1.5 text-[11px] text-slate-400">
            Never paste real passwords, PINs, or OTPs into any web form.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row pt-1">
          <button
            type="submit"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 shadow-lg shadow-cyan-400/20"
          >
            <ShieldCheck size={17} /> Analyse Email
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <RotateCcw size={15} /> Reset Fields
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TAB: UPI / Payment Scanner
// ---------------------------------------------------------------------------
function UPIScanner({ runWithMandatoryGps }) {
  const [upiInput, setUpiInput] = useState('');
  const [error, setError] = useState('');
  const [resultData, setResultData] = useState(null);

  const SAMPLE_UPI = 'prizewinners@ybl';
  const SAMPLE_MSG =
    'You have received ₹50,000. Scan QR and enter MPIN to claim your refund from our security team.';

  function validate() {
    if (!upiInput.trim()) return 'A UPI ID or payment message is required.';
    if (upiInput.trim().length < 3) return 'Input must be at least 3 characters.';
    return '';
  }

  function handleSubmit(e) {
    e.preventDefault();
    const err = validate();
    setError(err);
    if (err) return;

    const trimmed = upiInput.trim();
    runWithMandatoryGps({
      scanLabel: 'UPI / Payment Scan',
      onAuthorized: async (gpsLocation) => {
        const res = analyseUpi(trimmed);
        let savedScanId = null;
        let persistenceState = 'saved';
        try {
          const saved = await saveScanResult({
            scanType: 'upi',
            riskScore: res.score,
            riskCategory: res.category,
            indicators: res.indicators,
            inputSummary: trimmed,
            location: gpsLocation,
            requireGps: true,
          });
          savedScanId = saved?.data?.id ?? null;
        } catch {
          persistenceState = 'error';
        }
        setResultData({ res, location: gpsLocation, savedScanId, persistenceState });
      },
    });
  }

  function handleReset() {
    setUpiInput(''); setError(''); setResultData(null);
  }

  if (resultData) {
    return (
      <div>
        <AnalysisResult result={resultData.res} onReset={handleReset} />
        <ScanLocationSummaryCard
          location={resultData.location}
          persistenceState={resultData.persistenceState}
          savedScanId={resultData.savedScanId}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-xs text-rose-300">
        <AlertTriangle size={14} className="mt-0.5 shrink-0 text-rose-400" />
        <span>
          <strong className="text-rose-200">Privacy reminder:</strong> Never enter your actual UPI PIN, banking password, or OTP into any website. This scanner only accepts a UPI ID or a suspicious payment message.
        </span>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <FieldLabel htmlFor="upi-input" required>
            Suspicious UPI ID or Payment Message
          </FieldLabel>
          <textarea
            id="upi-input"
            rows={4}
            value={upiInput}
            onChange={(e) => { setUpiInput(e.target.value); if (error) setError(''); }}
            placeholder="e.g., prize-winner@paytm  —or—  paste a suspicious payment request message"
            className={`${inputClass(!!error)} resize-y`}
          />
          <FieldError message={error} />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setUpiInput(SAMPLE_UPI); setError(''); setResultData(null); }}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-medium text-cyan-300 transition hover:bg-cyan-400/20"
          >
            <Sparkles size={11} /> Sample UPI ID
          </button>
          <button
            type="button"
            onClick={() => { setUpiInput(SAMPLE_MSG); setError(''); setResultData(null); }}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-medium text-cyan-300 transition hover:bg-cyan-400/20"
          >
            <Sparkles size={11} /> Sample Payment Scam Message
          </button>
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 shadow-lg shadow-cyan-400/20"
          >
            <ShieldCheck size={17} /> Analyse UPI / Payment
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <RotateCcw size={15} /> Reset
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TAB: Screenshot Inspection (with optional visible text heuristic check)
// ---------------------------------------------------------------------------
const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
const MAX_SIZE_MB = 5;

function ScreenshotScanner({ runWithMandatoryGps }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [imageDimensions, setImageDimensions] = useState(null);
  const [visibleText, setVisibleText] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const handleFile = useCallback((f) => {
    if (!f) return;
    setError('');
    setSubmitted(null);
    setImageDimensions(null);

    if (!ACCEPTED_TYPES.includes(f.type)) {
      setError('Only JPEG, PNG, WebP, or GIF images are accepted.');
      setFile(null); setPreview(null);
      return;
    }
    if (f.size > MAX_SIZE_MB * 1024 * 1024) {
      setError(`File must be smaller than ${MAX_SIZE_MB} MB. Selected file is ${(f.size / 1024 / 1024).toFixed(1)} MB.`);
      setFile(null); setPreview(null);
      return;
    }

    setFile(f);
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      setPreview(dataUrl);
      const img = new window.Image();
      img.onload = () => setImageDimensions({ width: img.naturalWidth, height: img.naturalHeight });
      img.src = dataUrl;
    };
    reader.readAsDataURL(f);
  }, []);

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) handleFile(dropped);
  }

  function handleReset() {
    setFile(null);
    setPreview(null);
    setImageDimensions(null);
    setVisibleText('');
    setError('');
    setSubmitted(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!file) {
      setError('Please select or drop a screenshot image file.');
      return;
    }

    runWithMandatoryGps({
      scanLabel: 'Screenshot Inspection',
      onAuthorized: async (gpsLocation) => {
        const textTrimmed = visibleText.trim();
        let textAnalysis = null;
        let savedScanId = null;
        let persistenceState = 'local';

        if (textTrimmed.length >= 3) {
          textAnalysis = analyseUpi(textTrimmed);
          try {
            const saved = await saveScanResult({
              scanType: 'upi',
              riskScore: textAnalysis.score,
              riskCategory: textAnalysis.category,
              indicators: textAnalysis.indicators,
              inputSummary: `screenshot-text:${textTrimmed.slice(0, 60)}`,
              location: gpsLocation,
              requireGps: true,
            });
            savedScanId = saved?.data?.id ?? null;
            persistenceState = 'saved';
          } catch {
            persistenceState = 'error';
          }
        }

        setSubmitted({
          name: file.name,
          size: (file.size / 1024).toFixed(1),
          type: file.type,
          dimensions: imageDimensions,
          timestamp: new Date().toLocaleTimeString(),
          location: gpsLocation,
          textAnalysis,
          savedScanId,
          persistenceState,
        });
      },
    });
  }

  if (submitted) {
    return (
      <div className="space-y-5">
        <div
          role="status"
          className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-cyan-400/15 p-2 text-cyan-300">
                <ImageIcon size={20} />
              </div>
              <div>
                <h4 className="text-base font-semibold text-white">Screenshot Inspection Summary</h4>
                <p className="text-xs text-slate-400">
                  {submitted.name} · {submitted.size} KB
                  {submitted.dimensions ? ` · ${submitted.dimensions.width}×${submitted.dimensions.height}px` : ''}
                </p>
              </div>
            </div>
            <span className="text-xs font-mono text-slate-400">{submitted.timestamp}</span>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#080d18] p-4 text-xs text-slate-300 space-y-2">
            <p className="font-semibold text-cyan-300">Manual Visual Red-Flag Checklist:</p>
            <ul className="list-disc pl-4 space-y-1 text-slate-400">
              <li>Verify mismatched fonts, cropped status bars, or blurry transaction reference IDs on payment receipts.</li>
              <li>Confirm whether a purported &ldquo;credited&rdquo; transfer actually appears inside your official banking app balance.</li>
              <li>Never scan unverified QR overlays or enter a UPI PIN to &ldquo;receive&rdquo; funds.</li>
            </ul>
          </div>
        </div>

        {submitted.textAnalysis && (
          <AnalysisResult result={submitted.textAnalysis} onReset={handleReset} />
        )}

        <ScanLocationSummaryCard
          location={submitted.location}
          persistenceState={submitted.persistenceState}
          savedScanId={submitted.savedScanId}
        />

        {!submitted.textAnalysis && (
          <button
            type="button"
            onClick={handleReset}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <RotateCcw size={15} /> Inspect Another Screenshot
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-4 py-3 text-xs text-slate-300">
        <Info size={14} className="mt-0.5 shrink-0 text-cyan-400" />
        <span>
          Upload a payment screenshot, suspicious QR notice, or chat capture for safe client-side visual review. Optionally paste visible text from the screenshot below to run heuristic scoring.
        </span>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div
          role="button"
          tabIndex={0}
          aria-label="Click or drag to upload screenshot"
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click(); }}
          className={`flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed transition select-none ${
            dragging
              ? 'border-cyan-400 bg-cyan-400/10'
              : 'border-slate-700 bg-slate-900/30 hover:border-cyan-400/50 hover:bg-cyan-400/5'
          }`}
        >
          <div className={`rounded-xl p-3 transition ${dragging ? 'bg-cyan-400/20 text-cyan-300' : 'bg-slate-800 text-slate-400'}`}>
            <Upload size={24} />
          </div>
          <div className="text-center px-4">
            <p className="text-sm font-medium text-slate-300">
              {dragging ? 'Drop image here' : 'Click to upload or drag & drop'}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              JPEG, PNG, WebP, GIF · Max {MAX_SIZE_MB} MB (remains locally in browser)
            </p>
          </div>
        </div>

        <input
          ref={inputRef}
          id="screenshot-input"
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
          aria-label="Upload screenshot image"
        />

        <FieldError message={error} />

        {preview && (
          <div className="relative rounded-2xl border border-slate-800 bg-slate-900/40 p-2 overflow-hidden">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); handleReset(); }}
              aria-label="Remove image"
              className="absolute right-3 top-3 z-10 rounded-full bg-slate-900/80 p-1.5 text-slate-400 hover:text-white transition"
            >
              <X size={14} />
            </button>
            <img
              src={preview}
              alt="Uploaded screenshot preview"
              className="mx-auto max-h-60 rounded-xl object-contain"
            />
            <p className="mt-2 text-center text-xs text-slate-400">
              {file?.name} · {(file?.size / 1024).toFixed(1)} KB
              {imageDimensions ? ` · ${imageDimensions.width}×${imageDimensions.height}px` : ''}
            </p>
          </div>
        )}

        <div>
          <FieldLabel htmlFor="screenshot-visible-text">
            Optional: Suspicious Text or UPI ID Visible in Screenshot
          </FieldLabel>
          <textarea
            id="screenshot-visible-text"
            rows={2}
            value={visibleText}
            onChange={(e) => setVisibleText(e.target.value)}
            placeholder="Optional — copy any UPI ID, URL, or text visible in the image for heuristic evaluation…"
            className={`${inputClass(false)} resize-y`}
          />
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={!file}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 shadow-lg shadow-cyan-400/20 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ShieldCheck size={17} /> Inspect Screenshot
          </button>
          {file && (
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
            >
              <RotateCcw size={15} /> Clear
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TAB configuration
// ---------------------------------------------------------------------------
const TABS = [
  {
    id: 'url',
    label: 'URL',
    fullLabel: 'URL Scanner',
    icon: LinkIcon,
    color: 'text-cyan-400',
    bg: 'bg-cyan-400/10',
    component: URLScanner,
  },
  {
    id: 'sms',
    label: 'SMS',
    fullLabel: 'SMS / WhatsApp',
    icon: MessageSquareText,
    color: 'text-violet-400',
    bg: 'bg-violet-400/10',
    component: SMSScanner,
  },
  {
    id: 'email',
    label: 'Email',
    fullLabel: 'Email Scanner',
    icon: Mail,
    color: 'text-amber-400',
    bg: 'bg-amber-400/10',
    component: EmailScanner,
  },
  {
    id: 'upi',
    label: 'UPI',
    fullLabel: 'UPI / Payment',
    icon: CreditCard,
    color: 'text-rose-400',
    bg: 'bg-rose-400/10',
    component: UPIScanner,
  },
  {
    id: 'screenshot',
    label: 'Screenshot',
    fullLabel: 'Screenshot Inspection',
    icon: ImageIcon,
    color: 'text-emerald-400',
    bg: 'bg-emerald-400/10',
    component: ScreenshotScanner,
  },
];

// ---------------------------------------------------------------------------
// Authenticated Access Gate (rendered when visitor is not signed in)
// ---------------------------------------------------------------------------
function ScannerAuthGate() {
  return (
    <div className="p-6 sm:p-10 text-center space-y-6">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-400/10 text-cyan-400">
        <LockKeyhole size={30} />
      </div>

      <div className="mx-auto max-w-xl space-y-2.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-0.5 text-xs font-semibold text-cyan-300">
          Registered Account Required Before Scanning
        </span>
        <h3 className="text-2xl font-bold text-white">
          Sign In or Register to Run Fraud Scans
        </h3>
        <p className="text-sm leading-relaxed text-slate-300">
          To prevent platform abuse, protect personal scan history, and maintain verified per-scan GPS audit records, CyberShield scanners are accessible only to authenticated accounts.
        </p>
      </div>

      {/* 5 Available Scanners Preview */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 max-w-2xl mx-auto text-xs">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <div
              key={t.id}
              className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-800 bg-[#080d18] p-3 text-slate-300"
            >
              <div className={`rounded-lg p-2 ${t.bg} ${t.color}`}>
                <Icon size={16} />
              </div>
              <span className="font-medium truncate max-w-full">{t.label}</span>
            </div>
          );
        })}
      </div>

      {/* Login & Registration CTAs */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <Link
          to="/login?redirect=/scanner"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-6 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-400/20 transition hover:bg-cyan-300"
        >
          <LogIn size={17} /> Sign In to Scan
        </Link>
        <Link
          to="/register"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-6 py-3 text-sm font-semibold text-slate-200 transition hover:border-cyan-400/50 hover:text-white"
        >
          <UserPlus size={17} /> Create Free Account
        </Link>
      </div>

      <p className="text-[11px] text-slate-400">
        Every scan requires fresh browser GPS permission prior to execution. Review our{' '}
        <Link to="/privacy-policy" className="text-cyan-400 hover:underline">
          Privacy Policy
        </Link>{' '}
        and{' '}
        <Link to="/terms" className="text-cyan-400 hover:underline">
          Terms &amp; Conditions
        </Link>
        .
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main exported component
// ---------------------------------------------------------------------------
export default function UnifiedScanner({ initialTab = 'url' }) {
  const { user, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState(
    TABS.some((t) => t.id === initialTab) ? initialTab : 'url'
  );
  const [pendingAction, setPendingAction] = useState(null);
  const [gpsState, setGpsState] = useState({
    phase: 'idle', // 'idle' | 'prompt' | 'requesting' | 'blocked'
    status: null,
    error: '',
    guidance: '',
  });

  function runWithMandatoryGps({ scanLabel, onAuthorized }) {
    setPendingAction({ scanLabel, onAuthorized });
    setGpsState({
      phase: 'prompt',
      status: null,
      error: '',
      guidance: '',
    });
  }

  async function handleRequestFreshGps() {
    if (!pendingAction) return;
    setGpsState({
      phase: 'requesting',
      status: null,
      error: '',
      guidance: '',
    });

    const loc = await captureFreshGpsLocation(true);
    if (loc.allowed) {
      const action = pendingAction;
      setPendingAction(null);
      setGpsState({ phase: 'idle', status: null, error: '', guidance: '' });
      await action.onAuthorized(loc);
    } else {
      setGpsState({
        phase: 'blocked',
        status: loc.status,
        error: loc.error || 'Fresh GPS permission was denied or unavailable.',
        guidance: loc.guidance || '',
      });
    }
  }

  function handleCancelGpsPrompt() {
    setPendingAction(null);
    setGpsState({ phase: 'idle', status: null, error: '', guidance: '' });
  }

  function handleTabChange(nextTab) {
    setActiveTab(nextTab);
    handleCancelGpsPrompt();
  }

  const activeTabData = TABS.find((t) => t.id === activeTab);
  const ActiveComponent = activeTabData?.component;

  return (
    <section id="scanner" className="border-t border-white/10 bg-[#090f1d] py-20">
      <div className="mx-auto max-w-7xl px-6">
        {/* Section Header */}
        <div className="mx-auto max-w-3xl text-center mb-12">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3.5 py-1 text-xs font-medium text-cyan-400 mb-3">
            <Sparkles size={13} />
            Multi-Vector Threat Scanner
          </div>
          <h2 className="text-3xl font-extrabold text-white sm:text-4xl">
            Unified Five-Vector Fraud Scanner
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            Evaluate suspicious URLs, SMS or WhatsApp messages, emails, UPI payment requests, and fraud screenshots using AI-assisted explainable security heuristics.
          </p>
        </div>

        {/* Scanner Card */}
        <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#0f172a] shadow-2xl shadow-black/30 overflow-hidden">
          {authLoading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3">
              <Loader2 size={26} className="animate-spin text-cyan-400" />
              <p className="text-xs text-slate-400">Verifying account session…</p>
            </div>
          ) : !user ? (
            <ScannerAuthGate />
          ) : (
            <>
              {/* Tab Bar */}
              <div
                role="tablist"
                aria-label="Scanner type selection"
                className="flex overflow-x-auto border-b border-slate-800 px-4 pt-4 gap-1 scrollbar-none"
              >
                {TABS.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      aria-selected={isActive}
                      aria-controls={`panel-${tab.id}`}
                      id={`tab-${tab.id}`}
                      type="button"
                      onClick={() => handleTabChange(tab.id)}
                      className={`flex shrink-0 items-center gap-2 rounded-t-xl border border-b-0 px-4 py-2.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                        isActive
                          ? `border-slate-700 bg-[#0f172a] ${tab.color} border-b-[#0f172a]`
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Icon size={14} className="shrink-0" />
                      <span className="hidden sm:inline">{tab.fullLabel}</span>
                      <span className="sm:hidden">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Tab Panel */}
              <div
                role="tabpanel"
                id={`panel-${activeTab}`}
                aria-labelledby={`tab-${activeTab}`}
                className="p-6 sm:p-8"
              >
                {/* Mandatory Per-Scan GPS Info Banner */}
                <div className="mb-6 rounded-2xl border border-cyan-500/20 bg-[#080d18] p-4 text-xs flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-cyan-400/10 text-cyan-400 shrink-0">
                    <Navigation size={16} />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-200">
                      Per-Scan GPS Verification Active
                    </p>
                    <p className="mt-0.5 text-slate-400 text-[11px] leading-relaxed">
                      Every scan requests fresh browser GPS permission prior to execution. Denied or unavailable GPS blocks scanning.
                    </p>
                  </div>
                </div>

                {/* Panel Header */}
                <div className="mb-6 flex items-center gap-3">
                  {activeTabData && (
                    <>
                      <div className={`rounded-xl p-2.5 ${activeTabData.bg} ${activeTabData.color}`}>
                        <activeTabData.icon size={20} />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-white">
                          {activeTabData.fullLabel}
                        </h3>
                        <p className="text-xs text-slate-400">
                          Explainable heuristic risk scoring · Authenticated session ({user.name})
                        </p>
                      </div>
                    </>
                  )}
                </div>

                {gpsState.phase !== 'idle' && pendingAction ? (
                  <GpsPermissionModal
                    scanLabel={pendingAction.scanLabel}
                    gpsState={gpsState}
                    onAllowAndContinue={handleRequestFreshGps}
                    onRetry={handleRequestFreshGps}
                    onCancel={handleCancelGpsPrompt}
                  />
                ) : (
                  ActiveComponent && (
                    <ActiveComponent
                      key={activeTab}
                      runWithMandatoryGps={runWithMandatoryGps}
                    />
                  )
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
