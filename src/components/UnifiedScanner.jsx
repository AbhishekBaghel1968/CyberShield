/**
 * CyberShield — Unified Five-Vector Threat Scanner
 *
 * Workflow & Security Design:
 *  - Requires authenticated session (useAuth): logged-out visitors see Sign In / Register gate.
 *  - Separates one-time application-level consent (persisted via backend + per-user consent store)
 *    from per-scan browser geolocation permission (`maximumAge: 0`, ~15s timeout).
 *  - Load Sample, typing/pasting, and tab switching NEVER trigger GPS or modals.
 *  - Once application consent is recorded, clicking Analyse goes DIRECTLY to automatic fresh
 *    GPS acquisition -> deterministic heuristic analysis -> authenticated backend persistence.
 *  - Duplicate scan submissions prevented via in-flight lock + disabled loading controls.
 *  - Guaranteed loading state cleanup in `finally` across all success and error paths.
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
import {
  captureFreshGpsLocation,
  hasUserAppConsent,
  GPS_STATUS,
} from '../services/locationService.js';
import { saveScanResult } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';

// ---------------------------------------------------------------------------
// One-Time Application Location Consent Dialog
// Shown ONLY when user has not yet granted application-level consent.
// ---------------------------------------------------------------------------
function OneTimeConsentModal({ scanLabel, savingConsent, error, onConfirmConsent, onCancel }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="one-time-consent-title"
      className="rounded-lg border border-[#C5DDD5] bg-white p-6 space-y-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] p-2.5 shrink-0 text-[#1F5E4B]">
            <Navigation size={20} />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded border border-[#C5DDD5] bg-[#ECF4F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#1F5E4B]">
              <MapPin size={11} /> One-Time Location Consent Setup
            </span>
            <h4 id="one-time-consent-title" className="mt-1.5 text-lg font-bold text-[#1A202C]">
              Enable Per-Scan GPS Verification for {scanLabel}
            </h4>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          disabled={savingConsent}
          aria-label="Cancel and return to form"
          className="rounded-md border border-[#E2E4E9] p-1.5 text-[#6B7280] hover:bg-[#F3F2EE] hover:text-[#1A202C] transition-colors"
        >
          <X size={16} />
        </button>
      </div>

      <div className="rounded-lg border border-[#E2E4E9] bg-[#F3F2EE] p-4 space-y-2.5 text-xs text-[#4A5568]">
        <p>
          <strong className="text-[#1A202C]">Why location is required:</strong> CyberShield captures a fresh GPS snapshot at the moment each scan is submitted to establish verified scan-time security context.
        </p>
        <ul className="space-y-1.5 text-[#4A5568] list-disc pl-4">
          <li>
            You only grant this application-level consent <strong className="text-[#1A202C]">once</strong>. Future scans will automatically request fresh GPS when you click Analyse without repeating this dialog.
          </li>
          <li>
            Zero background or continuous tracking (<code className="text-[#1F5E4B] font-mono">maximumAge: 0</code> one-shot capture only). Geo-IP never substitutes for denied GPS.
          </li>
          <li>
            <strong className="text-[#1A202C]">Accuracy note:</strong> Scan Location records where your device initiated the scan, not the remote scammer&apos;s location.
          </li>
        </ul>
        <p className="text-[11px] text-[#6B7280] pt-1">
          See our{' '}
          <Link to="/privacy-policy" className="text-[#1F5E4B] font-medium underline hover:text-[#17493A]">
            Privacy Policy
          </Link>
          .
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-[#EFC5C5] bg-[#FDF2F2] p-3 text-xs text-[#A62626] flex items-center gap-2">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={savingConsent}
          className="rounded-lg border border-[#CBD0D8] bg-white px-4 py-2.5 text-sm font-medium text-[#1A202C] transition-colors hover:bg-[#F3F2EE] disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirmConsent}
          disabled={savingConsent}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1F5E4B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#17493A] disabled:opacity-60"
        >
          {savingConsent ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Saving Consent…
            </>
          ) : (
            <>
              <Navigation size={16} />
              Grant One-Time Consent &amp; Scan
            </>
          )}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inline Recoverable GPS / API Error Alert (shown cleanly on form without modal loop)
// ---------------------------------------------------------------------------
function ScanErrorBanner({ error, busy, onRetry, onDismiss }) {
  if (!error) return null;

  const title =
    error.type === GPS_STATUS.DENIED
      ? 'Browser Location Permission Denied'
      : error.type === GPS_STATUS.TIMEOUT
      ? 'GPS Acquisition Timed Out'
      : error.type === GPS_STATUS.UNAVAILABLE
      ? 'Device Location Unavailable'
      : error.type === GPS_STATUS.UNSUPPORTED
      ? 'Browser Geolocation Unsupported'
      : error.type === GPS_STATUS.CONSENT_REQUIRED
      ? 'Location Consent Required'
      : 'Scan Submission Error';

  return (
    <div
      role="alert"
      className="mb-5 rounded-lg border border-[#EFC5C5] bg-[#FDF2F2] p-4 space-y-2.5 text-xs text-[#4A5568]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-[#A62626]">
          <AlertCircle size={16} className="shrink-0" />
          <span>{title}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="text-[#A62626]/80 hover:text-[#1A202C]"
        >
          <X size={14} />
        </button>
      </div>

      <p className="leading-relaxed text-[#1A202C]">{error.message}</p>

      {error.guidance && (
        <p className="rounded-md border border-[#EFC5C5] bg-white px-3 py-2 text-[11px] text-[#4A5568]">
          <strong className="text-[#1A202C]">How to fix:</strong> {error.guidance}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {onRetry && (
          <button
            type="button"
            disabled={busy}
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1F5E4B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#17493A] transition-colors disabled:opacity-50"
          >
            <RefreshCw size={13} />
            Retry GPS &amp; Analyse
          </button>
        )}
        <span className="text-[11px] text-[#6B7280]">
          Geo-IP fallback is disabled when GPS fails or is denied.
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Verified Scan Location Summary Card (shown beside Result)
// ---------------------------------------------------------------------------
function ScanLocationSummaryCard({ location, savedScanId, localOnly = false }) {
  if (!location) return null;

  return (
    <div className="mt-4 rounded-lg border border-[#C6E2D1] bg-[#EEF7F1] p-4 text-xs space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F6E43]">
          <CheckCircle2 size={14} /> Verified Scan Location Recorded (Device GPS)
        </span>
        <span className="rounded bg-white border border-[#C6E2D1] px-2 py-0.5 font-mono text-[10px] text-[#1F6E43]">
          Source: GPS · Fresh Capture
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-3 text-[11px] text-[#4A5568]">
        <div>
          <span className="text-[#6B7280] block">Coordinates</span>
          <span className="font-mono text-[#1A202C]">
            {Number(location.latitude).toFixed(5)}, {Number(location.longitude).toFixed(5)}
          </span>
        </div>
        <div>
          <span className="text-[#6B7280] block">Accuracy</span>
          <span className="text-[#1A202C]">
            {location.accuracy != null ? `±${Math.round(location.accuracy)} meters` : 'Device GPS'}
          </span>
        </div>
        <div>
          <span className="text-[#6B7280] block">Captured At</span>
          <span className="text-[#1A202C]">
            {location.capturedAt ? new Date(location.capturedAt).toLocaleString() : 'Just now'}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#C6E2D1] text-[11px]">
        <span className="text-[#4A5568]">
          {localOnly
            ? 'Client-side visual inspection complete with verified fresh GPS context.'
            : 'Saved to your scan history. Note: this is your device Scan Location, not the scammer’s location.'}
        </span>
        {savedScanId && (
          <Link
            to={`/dashboard?tab=incidents&scanId=${savedScanId}`}
            className="inline-flex items-center gap-1 font-semibold text-[#1F5E4B] hover:text-[#17493A] underline"
          >
            <FileWarning size={12} /> Report Fraud Incident Separately
          </Link>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared field & button helpers
// ---------------------------------------------------------------------------
function FieldError({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-[#A62626]">
      <AlertCircle size={13} />
      {message}
    </p>
  );
}

function FieldLabel({ htmlFor, children, required }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-[#1A202C]">
      {children}
      {required && <span className="ml-0.5 text-[#1F5E4B]"> *</span>}
    </label>
  );
}

function inputClass(hasError) {
  return `w-full rounded-lg border bg-white px-4 py-2.5 text-sm text-[#1A202C] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 transition-colors ${
    hasError
      ? 'border-[#C94A4A] focus:border-[#A62626] focus:ring-[#A62626]/15'
      : 'border-[#CBD0D8] focus:border-[#1F5E4B] focus:ring-[#1F5E4B]/15'
  }`;
}

function AnalyseSubmitButton({ busy, phase, idleLabel, disabled = false }) {
  const label =
    phase === 'gps'
      ? 'Acquiring Fresh GPS…'
      : phase === 'saving'
      ? 'Saving Scan…'
      : idleLabel;

  return (
    <button
      type="submit"
      disabled={busy || disabled}
      className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#1F5E4B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#17493A] disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {busy ? <Loader2 size={17} className="animate-spin" /> : <ShieldCheck size={17} />}
      {label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// TAB: URL Scanner
// ---------------------------------------------------------------------------
function URLScanner({ executeScan, scanProgress, onClearError }) {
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
    if (scanProgress.busy) return;
    const err = validate();
    setError(err);
    if (err) return;

    const trimmed = url.trim();
    executeScan({
      scanLabel: 'URL Threat Scan',
      runScan: async (gpsLocation) => {
        const res = analyseUrl(trimmed);
        const saved = await saveScanResult({
          scanType: 'url',
          riskScore: res.score,
          riskCategory: res.category,
          indicators: res.indicators,
          inputSummary: trimmed,
          location: gpsLocation,
          requireGps: true,
        });
        setResultData({ res, location: gpsLocation, savedScanId: saved?.data?.id ?? null });
      },
    });
  }

  function handleReset() {
    setUrl('');
    setError('');
    setResultData(null);
    onClearError();
  }

  if (resultData) {
    return (
      <div>
        <AnalysisResult result={resultData.res} onReset={handleReset} />
        <ScanLocationSummaryCard location={resultData.location} savedScanId={resultData.savedScanId} />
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
              disabled={scanProgress.busy}
              onClick={() => { setUrl(SAMPLE); setError(''); setResultData(null); onClearError(); }}
              className="inline-flex items-center gap-1 rounded-md border border-[#C5DDD5] bg-[#ECF4F1] px-2.5 py-1 text-[11px] font-medium text-[#1F5E4B] transition-colors hover:bg-[#DFEBE6] disabled:opacity-50"
            >
              <Sparkles size={11} /> Load Sample
            </button>
          </div>
          <input
            id="url-input"
            type="url"
            value={url}
            onChange={(e) => { setUrl(e.target.value); if (error) setError(''); onClearError(); }}
            placeholder="https://example.com/verify?token=..."
            className={inputClass(!!error)}
          />
          <FieldError message={error} />
          <p className="mt-1.5 text-[11px] text-[#6B7280]">
            Tip: paste the full URL including http:// or https://
          </p>
        </div>

        <div className="flex gap-3">
          <AnalyseSubmitButton busy={scanProgress.busy} phase={scanProgress.phase} idleLabel="Analyse URL" />
          <button
            type="button"
            disabled={scanProgress.busy}
            onClick={handleReset}
            className="flex items-center justify-center gap-2 rounded-lg border border-[#CBD0D8] bg-white px-4 py-2.5 text-sm font-medium text-[#1A202C] transition-colors hover:bg-[#F3F2EE] disabled:opacity-50"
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
function SMSScanner({ executeScan, scanProgress, onClearError }) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [resultData, setResultData] = useState(null);

  const SAMPLE =
    'Urgent! Your SBI account has been suspended. Verify OTP immediately to avoid permanent block. Click here: http://sbi-verify.net';

  function handleSubmit(e) {
    e.preventDefault();
    if (scanProgress.busy) return;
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

    executeScan({
      scanLabel: 'SMS / WhatsApp Scan',
      runScan: async (gpsLocation) => {
        const res = analyseSms(trimmed);
        const saved = await saveScanResult({
          scanType: 'sms',
          riskScore: res.score,
          riskCategory: res.category,
          indicators: res.indicators,
          inputSummary: trimmed,
          location: gpsLocation,
          requireGps: true,
        });
        setResultData({ res, location: gpsLocation, savedScanId: saved?.data?.id ?? null });
      },
    });
  }

  function handleReset() {
    setMessage('');
    setError('');
    setResultData(null);
    onClearError();
  }

  if (resultData) {
    return (
      <div>
        <AnalysisResult result={resultData.res} onReset={handleReset} />
        <ScanLocationSummaryCard location={resultData.location} savedScanId={resultData.savedScanId} />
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
              <span className="text-[11px] text-[#6B7280]">{message.length} chars</span>
              <button
                type="button"
                disabled={scanProgress.busy}
                onClick={() => { setMessage(SAMPLE); setError(''); setResultData(null); onClearError(); }}
                className="inline-flex items-center gap-1 rounded-md border border-[#C5DDD5] bg-[#ECF4F1] px-2.5 py-1 text-[11px] font-medium text-[#1F5E4B] transition-colors hover:bg-[#DFEBE6] disabled:opacity-50"
              >
                <Sparkles size={11} /> Load Sample
              </button>
            </div>
          </div>
          <textarea
            id="sms-input"
            rows={5}
            value={message}
            onChange={(e) => { setMessage(e.target.value); if (error) setError(''); onClearError(); }}
            placeholder="Paste a suspicious SMS or WhatsApp message here…"
            className={`${inputClass(!!error)} resize-y`}
          />
          <FieldError message={error} />
        </div>

        <div className="flex gap-3">
          <AnalyseSubmitButton busy={scanProgress.busy} phase={scanProgress.phase} idleLabel="Analyse Message" />
          <button
            type="button"
            disabled={scanProgress.busy}
            onClick={handleReset}
            className="flex items-center justify-center gap-2 rounded-lg border border-[#CBD0D8] bg-white px-4 py-2.5 text-sm font-medium text-[#1A202C] transition-colors hover:bg-[#F3F2EE] disabled:opacity-50"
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

function EmailScanner({ executeScan, scanProgress, onClearError }) {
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
    if (scanProgress.busy) return;
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const payload = {
      sender: sender.trim(),
      subject: subject.trim(),
      body: body.trim(),
    };

    executeScan({
      scanLabel: 'Email Phishing Scan',
      runScan: async (gpsLocation) => {
        const res = analyseEmail(payload);
        const saved = await saveScanResult({
          scanType: 'email',
          riskScore: res.score,
          riskCategory: res.category,
          indicators: res.indicators,
          inputSummary: payload.sender,
          location: gpsLocation,
          requireGps: true,
        });
        setResultData({ res, location: gpsLocation, savedScanId: saved?.data?.id ?? null });
      },
    });
  }

  function handleReset() {
    setSender(''); setSubject(''); setBody(''); setErrors({}); setResultData(null);
    onClearError();
  }

  function handleSample() {
    setSender(SAMPLE_EMAIL.sender); setSubject(SAMPLE_EMAIL.subject); setBody(SAMPLE_EMAIL.body);
    setErrors({}); setResultData(null); onClearError();
  }

  if (resultData) {
    return (
      <div>
        <AnalysisResult result={resultData.res} onReset={handleReset} />
        <ScanLocationSummaryCard location={resultData.location} savedScanId={resultData.savedScanId} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E2E4E9]">
        <p className="text-xs text-[#6B7280]">
          Evaluates sender, subject, and body locally with explainable heuristics. Only safe metadata is saved.
        </p>
        <button
          type="button"
          disabled={scanProgress.busy}
          onClick={handleSample}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#C5DDD5] bg-[#ECF4F1] px-3 py-1.5 text-xs font-medium text-[#1F5E4B] transition-colors hover:bg-[#DFEBE6] disabled:opacity-50"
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
            onChange={(e) => { setSender(e.target.value); if (errors.sender) setErrors((p) => ({ ...p, sender: null })); onClearError(); }}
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
            onChange={(e) => { setSubject(e.target.value); if (errors.subject) setErrors((p) => ({ ...p, subject: null })); onClearError(); }}
            placeholder="e.g., Action Required: Verify your banking credentials"
            className={inputClass(!!errors.subject)}
          />
          <FieldError message={errors.subject} />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <FieldLabel htmlFor="email-body" required>Email Message Body</FieldLabel>
            <span className="text-[11px] text-[#6B7280]">{body.length} chars</span>
          </div>
          <textarea
            id="email-body"
            rows={5}
            value={body}
            onChange={(e) => { setBody(e.target.value); if (errors.body) setErrors((p) => ({ ...p, body: null })); onClearError(); }}
            placeholder="Paste email body content here…"
            className={`${inputClass(!!errors.body)} resize-y`}
          />
          <FieldError message={errors.body} />
          <p className="mt-1.5 text-[11px] text-[#6B7280]">
            Never paste real passwords, PINs, or OTPs into any web form.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row pt-1">
          <AnalyseSubmitButton busy={scanProgress.busy} phase={scanProgress.phase} idleLabel="Analyse Email" />
          <button
            type="button"
            disabled={scanProgress.busy}
            onClick={handleReset}
            className="flex items-center justify-center gap-2 rounded-lg border border-[#CBD0D8] bg-white px-4 py-2.5 text-sm font-medium text-[#1A202C] transition-colors hover:bg-[#F3F2EE] disabled:opacity-50"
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
function UPIScanner({ executeScan, scanProgress, onClearError }) {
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
    if (scanProgress.busy) return;
    const err = validate();
    setError(err);
    if (err) return;

    const trimmed = upiInput.trim();
    executeScan({
      scanLabel: 'UPI / Payment Scan',
      runScan: async (gpsLocation) => {
        const res = analyseUpi(trimmed);
        const saved = await saveScanResult({
          scanType: 'upi',
          riskScore: res.score,
          riskCategory: res.category,
          indicators: res.indicators,
          inputSummary: trimmed,
          location: gpsLocation,
          requireGps: true,
        });
        setResultData({ res, location: gpsLocation, savedScanId: saved?.data?.id ?? null });
      },
    });
  }

  function handleReset() {
    setUpiInput(''); setError(''); setResultData(null); onClearError();
  }

  if (resultData) {
    return (
      <div>
        <AnalysisResult result={resultData.res} onReset={handleReset} />
        <ScanLocationSummaryCard location={resultData.location} savedScanId={resultData.savedScanId} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-lg border border-[#EFC5C5] bg-[#FDF2F2] px-4 py-3 text-xs text-[#A62626]">
        <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[#A62626]" />
        <span>
          <strong className="text-[#1A202C]">Privacy reminder:</strong> Never enter your actual UPI PIN, banking password, or OTP into any website. This scanner only accepts a UPI ID or a suspicious payment message.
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
            onChange={(e) => { setUpiInput(e.target.value); if (error) setError(''); onClearError(); }}
            placeholder="e.g., prize-winner@paytm  —or—  paste a suspicious payment request message"
            className={`${inputClass(!!error)} resize-y`}
          />
          <FieldError message={error} />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={scanProgress.busy}
            onClick={() => { setUpiInput(SAMPLE_UPI); setError(''); setResultData(null); onClearError(); }}
            className="inline-flex items-center gap-1 rounded-md border border-[#C5DDD5] bg-[#ECF4F1] px-2.5 py-1 text-[11px] font-medium text-[#1F5E4B] transition-colors hover:bg-[#DFEBE6] disabled:opacity-50"
          >
            <Sparkles size={11} /> Load Sample UPI ID
          </button>
          <button
            type="button"
            disabled={scanProgress.busy}
            onClick={() => { setUpiInput(SAMPLE_MSG); setError(''); setResultData(null); onClearError(); }}
            className="inline-flex items-center gap-1 rounded-md border border-[#C5DDD5] bg-[#ECF4F1] px-2.5 py-1 text-[11px] font-medium text-[#1F5E4B] transition-colors hover:bg-[#DFEBE6] disabled:opacity-50"
          >
            <Sparkles size={11} /> Load Sample Payment Scam
          </button>
        </div>

        <div className="flex gap-3">
          <AnalyseSubmitButton busy={scanProgress.busy} phase={scanProgress.phase} idleLabel="Analyse UPI / Payment" />
          <button
            type="button"
            disabled={scanProgress.busy}
            onClick={handleReset}
            className="flex items-center justify-center gap-2 rounded-lg border border-[#CBD0D8] bg-white px-4 py-2.5 text-sm font-medium text-[#1A202C] transition-colors hover:bg-[#F3F2EE] disabled:opacity-50"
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

function ScreenshotScanner({ executeScan, scanProgress, onClearError }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [imageDimensions, setImageDimensions] = useState(null);
  const [visibleText, setVisibleText] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const SAMPLE_VISIBLE_TEXT =
    'Payment of Rs. 25,000 Pending. Enter UPI MPIN to claim reward on refund-desk@ybl';

  const handleFile = useCallback((f) => {
    if (!f) return;
    setError('');
    setSubmitted(null);
    setImageDimensions(null);
    onClearError();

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
  }, [onClearError]);

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) handleFile(dropped);
  }

  function handleLoadSampleText() {
    setVisibleText(SAMPLE_VISIBLE_TEXT);
    setError('');
    setSubmitted(null);
    onClearError();
  }

  function handleReset() {
    setFile(null);
    setPreview(null);
    setImageDimensions(null);
    setVisibleText('');
    setError('');
    setSubmitted(null);
    onClearError();
    if (inputRef.current) inputRef.current.value = '';
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (scanProgress.busy) return;
    const textTrimmed = visibleText.trim();
    if (!file && textTrimmed.length < 3) {
      setError('Please upload a screenshot image or enter suspicious visible text (min 3 characters).');
      return;
    }

    executeScan({
      scanLabel: 'Screenshot Inspection',
      runScan: async (gpsLocation) => {
        let textAnalysis = null;
        let savedScanId = null;

        if (textTrimmed.length >= 3) {
          textAnalysis = analyseUpi(textTrimmed);
          const saved = await saveScanResult({
            scanType: 'upi',
            riskScore: textAnalysis.score,
            riskCategory: textAnalysis.category,
            indicators: textAnalysis.indicators,
            inputSummary: `screenshot:${textTrimmed.slice(0, 60)}`,
            location: gpsLocation,
            requireGps: true,
          });
          savedScanId = saved?.data?.id ?? null;
        }

        setSubmitted({
          name: file ? file.name : 'Extracted Text Inspection',
          size: file ? (file.size / 1024).toFixed(1) : null,
          dimensions: imageDimensions,
          timestamp: new Date().toLocaleTimeString(),
          location: gpsLocation,
          textAnalysis,
          savedScanId,
        });
      },
    });
  }

  if (submitted) {
    return (
      <div className="space-y-5">
        <div
          role="status"
          className="rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="rounded-md border border-[#C5DDD5] bg-white p-2 text-[#1F5E4B]">
                <ImageIcon size={20} />
              </div>
              <div>
                <h4 className="text-base font-semibold text-[#1A202C]">Screenshot Inspection Summary</h4>
                <p className="text-xs text-[#4A5568]">
                  {submitted.name}
                  {submitted.size ? ` · ${submitted.size} KB` : ''}
                  {submitted.dimensions ? ` · ${submitted.dimensions.width}×${submitted.dimensions.height}px` : ''}
                </p>
              </div>
            </div>
            <span className="text-xs font-mono text-[#6B7280]">{submitted.timestamp}</span>
          </div>

          <div className="rounded-lg border border-[#E2E4E9] bg-white p-4 text-xs text-[#4A5568] space-y-2">
            <p className="font-semibold text-[#1F5E4B]">Manual Visual Red-Flag Checklist:</p>
            <ul className="list-disc pl-4 space-y-1 text-[#4A5568]">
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
          savedScanId={submitted.savedScanId}
          localOnly={!submitted.textAnalysis}
        />

        {!submitted.textAnalysis && (
          <button
            type="button"
            onClick={handleReset}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#CBD0D8] bg-white px-4 py-2.5 text-sm font-medium text-[#1A202C] transition-colors hover:bg-[#F3F2EE]"
          >
            <RotateCcw size={15} /> Inspect Another Screenshot
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-lg border border-[#E2E4E9] bg-[#F3F2EE] px-4 py-3 text-xs text-[#4A5568]">
        <Info size={14} className="mt-0.5 shrink-0 text-[#1F5E4B]" />
        <span>
          Upload a payment screenshot or chat capture for client-side visual review, and optionally paste visible text or UPI ID below to evaluate &amp; save to your scan history.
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
          className={`flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed transition-colors select-none ${
            dragging
              ? 'border-[#1F5E4B] bg-[#ECF4F1]'
              : 'border-[#CBD0D8] bg-[#FAF9F6] hover:border-[#1F5E4B] hover:bg-[#F3F2EE]'
          }`}
        >
          <div className={`rounded-lg p-3 transition-colors ${dragging ? 'bg-[#DFEBE6] text-[#1F5E4B]' : 'bg-white border border-[#E2E4E9] text-[#4A5568]'}`}>
            <Upload size={22} />
          </div>
          <div className="text-center px-4">
            <p className="text-sm font-medium text-[#1A202C]">
              {dragging ? 'Drop image here' : 'Click to upload or drag & drop'}
            </p>
            <p className="mt-0.5 text-xs text-[#6B7280]">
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
          <div className="relative rounded-lg border border-[#E2E4E9] bg-[#F3F2EE] p-3 overflow-hidden">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); handleReset(); }}
              aria-label="Remove image"
              className="absolute right-3 top-3 z-10 rounded-md border border-[#CBD0D8] bg-white p-1.5 text-[#4A5568] hover:text-[#1A202C] transition-colors"
            >
              <X size={14} />
            </button>
            <img
              src={preview}
              alt="Uploaded screenshot preview"
              className="mx-auto max-h-60 rounded-md object-contain"
            />
            <p className="mt-2 text-center text-xs text-[#6B7280]">
              {file?.name} · {(file?.size / 1024).toFixed(1)} KB
              {imageDimensions ? ` · ${imageDimensions.width}×${imageDimensions.height}px` : ''}
            </p>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-2">
            <FieldLabel htmlFor="screenshot-visible-text">
              Suspicious Text or UPI ID Visible in Screenshot
            </FieldLabel>
            <button
              type="button"
              disabled={scanProgress.busy}
              onClick={handleLoadSampleText}
              className="inline-flex items-center gap-1 rounded-md border border-[#C5DDD5] bg-[#ECF4F1] px-2.5 py-1 text-[11px] font-medium text-[#1F5E4B] transition-colors hover:bg-[#DFEBE6] disabled:opacity-50"
            >
              <Sparkles size={11} /> Load Sample
            </button>
          </div>
          <textarea
            id="screenshot-visible-text"
            rows={2}
            value={visibleText}
            onChange={(e) => { setVisibleText(e.target.value); if (error) setError(''); onClearError(); }}
            placeholder="Copy any UPI ID, URL, or text visible in the image for heuristic evaluation…"
            className={`${inputClass(false)} resize-y`}
          />
        </div>

        <div className="flex gap-3">
          <AnalyseSubmitButton
            busy={scanProgress.busy}
            phase={scanProgress.phase}
            idleLabel="Analyse Screenshot"
            disabled={!file && visibleText.trim().length < 3}
          />
          {(file || visibleText) && (
            <button
              type="button"
              disabled={scanProgress.busy}
              onClick={handleReset}
              className="flex items-center justify-center gap-2 rounded-lg border border-[#CBD0D8] bg-white px-4 py-2.5 text-sm font-medium text-[#1A202C] transition-colors hover:bg-[#F3F2EE] disabled:opacity-50"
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
  { id: 'url', label: 'URL', fullLabel: 'URL Scanner', icon: LinkIcon, color: 'text-[#1F5E4B]', bg: 'bg-[#ECF4F1]', component: URLScanner },
  { id: 'sms', label: 'SMS', fullLabel: 'SMS / WhatsApp', icon: MessageSquareText, color: 'text-[#2B4C7E]', bg: 'bg-[#EEF3F9]', component: SMSScanner },
  { id: 'email', label: 'Email', fullLabel: 'Email Scanner', icon: Mail, color: 'text-[#9A5B13]', bg: 'bg-[#FDF6EC]', component: EmailScanner },
  { id: 'upi', label: 'UPI', fullLabel: 'UPI / Payment', icon: CreditCard, color: 'text-[#A62626]', bg: 'bg-[#FDF2F2]', component: UPIScanner },
  { id: 'screenshot', label: 'Screenshot', fullLabel: 'Screenshot Inspection', icon: ImageIcon, color: 'text-[#1F6E43]', bg: 'bg-[#EEF7F1]', component: ScreenshotScanner },
];

// ---------------------------------------------------------------------------
// Authenticated Access Gate (rendered when visitor is not signed in)
// ---------------------------------------------------------------------------
function ScannerAuthGate() {
  return (
    <div className="p-6 sm:p-10 text-center space-y-6">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] text-[#1F5E4B]">
        <LockKeyhole size={26} />
      </div>

      <div className="mx-auto max-w-xl space-y-2.5">
        <span className="inline-flex items-center gap-1.5 rounded border border-[#C5DDD5] bg-[#ECF4F1] px-3 py-0.5 text-xs font-semibold text-[#1F5E4B]">
          Registered Account Required Before Scanning
        </span>
        <h3 className="text-2xl font-bold text-[#1A202C]">
          Sign In or Register to Run Fraud Scans
        </h3>
        <p className="text-sm leading-relaxed text-[#4A5568]">
          To prevent platform abuse, protect personal scan history, and maintain verified per-scan GPS audit records, CyberShield scanners are accessible only to authenticated accounts.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 max-w-2xl mx-auto text-xs">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <div
              key={t.id}
              className="flex flex-col items-center gap-1.5 rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] p-3 text-[#1A202C]"
            >
              <div className={`rounded-md border border-[#E2E4E9] p-2 ${t.bg} ${t.color}`}>
                <Icon size={16} />
              </div>
              <span className="font-medium truncate max-w-full">{t.label}</span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <Link
          to="/login?redirect=/scanner"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-[#1F5E4B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#17493A]"
        >
          <LogIn size={16} /> Sign In to Scan
        </Link>
        <Link
          to="/register"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-[#CBD0D8] bg-white px-5 py-2.5 text-sm font-semibold text-[#1A202C] transition-colors hover:bg-[#F3F2EE]"
        >
          <UserPlus size={16} /> Create Free Account
        </Link>
      </div>

      <p className="text-[11px] text-[#6B7280]">
        Grant consent once at registration or first scan; fresh GPS is acquired automatically on scan submission. Review our{' '}
        <Link to="/privacy-policy" className="text-[#1F5E4B] font-medium hover:underline">
          Privacy Policy
        </Link>{' '}
        and{' '}
        <Link to="/terms" className="text-[#1F5E4B] font-medium hover:underline">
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
  const { user, loading: authLoading, saveLocationConsent } = useAuth();
  const [activeTab, setActiveTab] = useState(
    TABS.some((t) => t.id === initialTab) ? initialTab : 'url'
  );

  // One-time application consent dialog state (only shown if consent missing/revoked)
  const [pendingConsentScan, setPendingConsentScan] = useState(null);
  const [savingConsent, setSavingConsent] = useState(false);
  const [consentModalError, setConsentModalError] = useState('');

  // Direct GPS + scan API state
  const inFlightRef = useRef(false);
  const [scanProgress, setScanProgress] = useState({
    busy: false,
    phase: 'idle', // 'idle' | 'gps' | 'saving'
    error: null,
    retryAction: null,
  });

  const appConsentActive = hasUserAppConsent(user);

  async function performDirectGpsScan({ scanLabel, runScan }) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setScanProgress({
      busy: true,
      phase: 'gps',
      error: null,
      retryAction: { scanLabel, runScan },
    });

    try {
      const gpsLocation = await captureFreshGpsLocation(true);
      if (!gpsLocation.allowed) {
        setScanProgress({
          busy: false,
          phase: 'idle',
          error: {
            type: gpsLocation.gpsStatus || GPS_STATUS.UNAVAILABLE,
            message: gpsLocation.error || 'Fresh GPS permission was denied or unavailable.',
            guidance: gpsLocation.guidance || '',
          },
          retryAction: { scanLabel, runScan },
        });
        return;
      }

      setScanProgress((prev) => ({ ...prev, phase: 'saving' }));
      await runScan(gpsLocation);
      setScanProgress({ busy: false, phase: 'idle', error: null, retryAction: null });
    } catch (err) {
      setScanProgress({
        busy: false,
        phase: 'idle',
        error: {
          type: err?.status ? `API_${err.status}` : 'SCAN_ERROR',
          message: err?.message || 'Unable to save or complete scan. Please retry.',
          guidance:
            err?.status === 401
              ? 'Your session expired. Sign in again and retry.'
              : err?.status === 422
              ? 'Backend rejected invalid scan fields. Verify input and click Retry.'
              : 'Verify backend connectivity and click Retry GPS & Analyse.',
        },
        retryAction: { scanLabel, runScan },
      });
    } finally {
      inFlightRef.current = false;
    }
  }

  function executeScan({ scanLabel, runScan }) {
    if (inFlightRef.current) return;

    if (!hasUserAppConsent(user)) {
      setConsentModalError('');
      setPendingConsentScan({ scanLabel, runScan });
      return;
    }

    // Valid application consent already exists -> skip custom modal completely!
    performDirectGpsScan({ scanLabel, runScan });
  }

  async function handleConfirmOneTimeConsent() {
    if (!pendingConsentScan || savingConsent) return;
    setSavingConsent(true);
    setConsentModalError('');
    try {
      await saveLocationConsent(true);
      const nextScan = pendingConsentScan;
      setPendingConsentScan(null);
      await performDirectGpsScan(nextScan);
    } catch (err) {
      setConsentModalError(err?.message || 'Could not save location consent. Please try again.');
    } finally {
      setSavingConsent(false);
    }
  }

  function handleCancelConsentModal() {
    if (savingConsent) return;
    setPendingConsentScan(null);
    setConsentModalError('');
  }

  function handleClearError() {
    if (scanProgress.error) {
      setScanProgress((prev) => ({ ...prev, error: null }));
    }
  }

  function handleRetryScan() {
    if (scanProgress.retryAction && !inFlightRef.current) {
      executeScan(scanProgress.retryAction);
    }
  }

  function handleTabChange(nextTab) {
    if (inFlightRef.current || savingConsent) return;
    setActiveTab(nextTab);
    setPendingConsentScan(null);
    setConsentModalError('');
    setScanProgress({ busy: false, phase: 'idle', error: null, retryAction: null });
  }

  const activeTabData = TABS.find((t) => t.id === activeTab);
  const ActiveComponent = activeTabData?.component;

  return (
    <section id="scanner" className="border-t border-[#E2E4E9] bg-[#FAF9F6] py-16">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center mb-10">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#C5DDD5] bg-[#ECF4F1] px-3 py-1 text-xs font-medium text-[#1F5E4B] mb-3">
            <Sparkles size={13} />
            Multi-Vector Threat Scanner
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-[#1A202C] sm:text-4xl">
            Unified Five-Vector Fraud Scanner
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#4A5568]">
            Evaluate suspicious URLs, SMS or WhatsApp messages, emails, UPI payment requests, and fraud screenshots using AI-assisted explainable security heuristics.
          </p>
        </div>

        <div className="mx-auto max-w-3xl rounded-xl border border-[#E2E4E9] bg-white overflow-hidden">
          {authLoading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3">
              <Loader2 size={24} className="animate-spin text-[#1F5E4B]" />
              <p className="text-xs text-[#6B7280]">Verifying account session…</p>
            </div>
          ) : !user ? (
            <ScannerAuthGate />
          ) : (
            <>
              {/* Tab Bar */}
              <div
                role="tablist"
                aria-label="Scanner type selection"
                className="flex overflow-x-auto border-b border-[#E2E4E9] bg-[#F3F2EE] px-4 pt-3 gap-1 scrollbar-none"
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
                      className={`flex shrink-0 items-center gap-2 rounded-t-lg border border-b-0 px-4 py-2.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B] ${
                        isActive
                          ? `border-[#E2E4E9] bg-white ${tab.color}`
                          : 'border-transparent text-[#4A5568] hover:text-[#1A202C]'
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
                {/* Status Banner: Clean & non-blocking */}
                <div className="mb-6 rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] p-4 text-xs flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-md border border-[#C5DDD5] bg-[#ECF4F1] text-[#1F5E4B] shrink-0">
                      <Navigation size={15} />
                    </div>
                    <div>
                      <p className="font-semibold text-[#1A202C]">
                        {appConsentActive
                          ? 'Direct Scan Ready — Automatic Fresh GPS Enabled'
                          : 'One-Time Location Consent Needed Before First Scan'}
                      </p>
                      <p className="mt-0.5 text-[#6B7280] text-[11px] leading-relaxed">
                        {appConsentActive
                          ? 'One-time consent recorded. Clicking Analyse automatically acquires fresh browser GPS (maximumAge: 0) with no extra confirmation popups.'
                          : 'You will be asked to confirm location consent once when starting your first scan.'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded px-2.5 py-0.5 text-[10px] font-semibold border ${
                      appConsentActive
                        ? 'bg-[#EEF7F1] text-[#1F6E43] border-[#C6E2D1]'
                        : 'bg-[#FDF6EC] text-[#9A5B13] border-[#EED7B4]'
                    }`}
                  >
                    {appConsentActive ? 'Consent Saved' : 'Setup Needed'}
                  </span>
                </div>

                {/* Panel Header */}
                <div className="mb-6 flex items-center gap-3">
                  {activeTabData && (
                    <>
                      <div className={`rounded-md border border-[#E2E4E9] p-2.5 ${activeTabData.bg} ${activeTabData.color}`}>
                        <activeTabData.icon size={18} />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-[#1A202C]">
                          {activeTabData.fullLabel}
                        </h3>
                        <p className="text-xs text-[#6B7280]">
                          Explainable heuristic risk scoring · Authenticated session ({user.name})
                        </p>
                      </div>
                    </>
                  )}
                </div>

                <ScanErrorBanner
                  error={scanProgress.error}
                  busy={scanProgress.busy}
                  onRetry={handleRetryScan}
                  onDismiss={handleClearError}
                />

                {pendingConsentScan ? (
                  <OneTimeConsentModal
                    scanLabel={pendingConsentScan.scanLabel}
                    savingConsent={savingConsent}
                    error={consentModalError}
                    onConfirmConsent={handleConfirmOneTimeConsent}
                    onCancel={handleCancelConsentModal}
                  />
                ) : (
                  ActiveComponent && (
                    <ActiveComponent
                      key={activeTab}
                      executeScan={executeScan}
                      scanProgress={scanProgress}
                      onClearError={handleClearError}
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
