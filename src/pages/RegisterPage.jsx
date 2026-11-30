/**
 * CyberShield Phase 4 — Register Page
 *
 * Connects to the real POST /api/auth/register endpoint via AuthContext.
 * On success: redirects to /login with a success notification.
 * Already-authenticated users are redirected immediately to their dashboard.
 *
 * Validation mirrors the backend rules:
 *   - name: 2–120 chars
 *   - email: valid format
 *   - password: min 8 chars, confirm must match
 */

import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MapPin,
  Navigation,
} from 'lucide-react';
import EmergencyBanner from '../components/EmergencyBanner';
import { useAuth } from '../context/AuthContext';
import { captureFreshGpsLocation, GPS_STATUS } from '../services/locationService';

function inputClass(hasError) {
  return `w-full rounded-xl border bg-[#080d18] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 transition ${
    hasError
      ? 'border-rose-500/80 focus:border-rose-500 focus:ring-rose-500'
      : 'border-slate-800 focus:border-cyan-400 focus:ring-cyan-400'
  }`;
}

function PasswordStrength({ password }) {
  if (!password) return null;
  const hasLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  const score = [hasLength, hasUpper, hasNumber, hasSpecial].filter(Boolean).length;

  const colors = ['bg-rose-500', 'bg-orange-500', 'bg-amber-400', 'bg-emerald-500'];
  const labels = ['Weak', 'Fair', 'Good', 'Strong'];

  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors ${
              i < score ? colors[score - 1] : 'bg-slate-800'
            }`}
          />
        ))}
      </div>
      <p className="text-[11px] text-slate-400">
        Password strength:{' '}
        <span
          className={`font-semibold ${
            score >= 3
              ? 'text-emerald-400'
              : score === 2
              ? 'text-amber-400'
              : 'text-rose-400'
          }`}
        >
          {labels[score - 1] || 'Very weak'}
        </span>
      </p>
    </div>
  );
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading, register } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [locationConsent, setLocationConsent] = useState(false);
  const [browserGpsState, setBrowserGpsState] = useState('idle'); // 'idle' | 'requesting' | 'granted' | 'denied' | 'error'
  const [browserGpsMessage, setBrowserGpsMessage] = useState('');
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Already logged in → redirect to dashboard
  useEffect(() => {
    if (!authLoading && user) {
      navigate(user.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
    }
  }, [user, authLoading, navigate]);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function validate() {
    const errs = {};
    if (!name.trim()) errs.name = 'Full name is required.';
    else if (name.trim().length < 2) errs.name = 'Name must be at least 2 characters.';

    if (!email.trim()) errs.email = 'Email address is required.';
    else if (!emailRegex.test(email.trim()))
      errs.email = 'Please enter a valid email address.';

    if (!password) errs.password = 'Password is required.';
    else if (password.length < 8) errs.password = 'Password must be at least 8 characters.';

    if (!confirm) errs.confirm = 'Please confirm your password.';
    else if (confirm !== password) errs.confirm = 'Passwords do not match.';

    if (!agreed) errs.agreed = 'You must agree to the Terms and Privacy Policy before registering.';
    if (!locationConsent) {
      errs.locationConsent =
        'One-time location consent is required so CyberShield can capture fresh GPS snapshots when you run scans.';
    }
    return errs;
  }

  async function handleEnableBrowserLocation() {
    setBrowserGpsState('requesting');
    setBrowserGpsMessage('');
    const loc = await captureFreshGpsLocation(true);
    if (loc.allowed) {
      setLocationConsent(true);
      if (errors.locationConsent) setErrors((p) => ({ ...p, locationConsent: null }));
      setBrowserGpsState('granted');
      setBrowserGpsMessage('Browser location permission granted.');
    } else if (loc.gpsStatus === GPS_STATUS.DENIED) {
      setBrowserGpsState('denied');
      setBrowserGpsMessage(loc.guidance || 'Browser location permission was denied.');
    } else {
      setBrowserGpsState('error');
      setBrowserGpsMessage(loc.error || 'Could not verify browser location right now.');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setApiError('');

    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      await register(name.trim(), email.trim().toLowerCase(), password, locationConsent);
      // Redirect to login with a success message in location state
      navigate('/login', {
        replace: true,
        state: { registered: true, email: email.trim().toLowerCase() },
      });
    } catch (err) {
      if (err.status === 409) {
        setApiError('An account with this email already exists. Please log in instead.');
      } else if (err.status === 422) {
        setApiError('Please check your details and try again.');
      } else if (err.status === 429) {
        setApiError('Too many registration attempts. Please wait 15 minutes and try again.');
      } else if (err.status === 503) {
        setApiError('Service is temporarily unavailable. Please try again shortly.');
      } else {
        setApiError(err.message ?? 'Registration failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100 flex flex-col">
      <EmergencyBanner />

      <header className="border-b border-white/10 bg-[#080d18]/90 px-6 py-4 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link
            to="/"
            className="flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-lg"
          >
            <div className="rounded-xl bg-cyan-400/10 p-2 text-cyan-400 transition-colors group-hover:bg-cyan-400/20">
              <ShieldCheck size={24} />
            </div>
            <span className="text-lg font-bold tracking-wide text-white">
              Cyber<span className="text-cyan-400">Shield</span>
            </span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-cyan-400 transition"
          >
            <ArrowLeft size={15} /> Back to Home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="pointer-events-none absolute left-1/2 top-1/3 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-500/5 blur-3xl" />

        <div className="relative w-full max-w-md">
          <div className="rounded-3xl border border-white/10 bg-[#0f172a] p-8 shadow-2xl shadow-black/40">

            {/* Header */}
            <div className="mb-8 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-400/10 text-cyan-400">
                <User size={26} />
              </div>
              <h1 className="text-2xl font-extrabold text-white">Create account</h1>
              <p className="mt-1.5 text-sm text-slate-400">
                Join CyberShield and protect your digital life
              </p>
            </div>

            {/* API error banner */}
            {apiError && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
              >
                <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-400" />
                <span>{apiError}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              {/* Full Name */}
              <div>
                <label htmlFor="reg-name" className="mb-2 block text-sm font-medium text-slate-200">
                  Full Name <span className="text-cyan-400">*</span>
                </label>
                <div className="relative">
                  <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    id="reg-name"
                    type="text"
                    value={name}
                    autoComplete="name"
                    disabled={submitting}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errors.name) setErrors((p) => ({ ...p, name: null }));
                    }}
                    placeholder="Your full name"
                    className={`${inputClass(!!errors.name)} pl-10 disabled:opacity-60`}
                  />
                </div>
                {errors.name && (
                  <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-400">
                    <AlertCircle size={12} /> {errors.name}
                  </p>
                )}
              </div>

              {/* Email */}
              <div>
                <label htmlFor="reg-email" className="mb-2 block text-sm font-medium text-slate-200">
                  Email Address <span className="text-cyan-400">*</span>
                </label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    autoComplete="email"
                    disabled={submitting}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setApiError('');
                      if (errors.email) setErrors((p) => ({ ...p, email: null }));
                    }}
                    placeholder="you@example.com"
                    className={`${inputClass(!!errors.email)} pl-10 disabled:opacity-60`}
                  />
                </div>
                {errors.email && (
                  <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-400">
                    <AlertCircle size={12} /> {errors.email}
                  </p>
                )}
              </div>

              {/* Password */}
              <div>
                <label htmlFor="reg-password" className="mb-2 block text-sm font-medium text-slate-200">
                  Password <span className="text-cyan-400">*</span>
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    autoComplete="new-password"
                    disabled={submitting}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((p) => ({ ...p, password: null }));
                    }}
                    placeholder="Min. 8 characters"
                    className={`${inputClass(!!errors.password)} pl-10 pr-11 disabled:opacity-60`}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition focus:outline-none"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && (
                  <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-400">
                    <AlertCircle size={12} /> {errors.password}
                  </p>
                )}
                <PasswordStrength password={password} />
              </div>

              {/* Confirm Password */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="reg-confirm" className="text-sm font-medium text-slate-200">
                    Confirm Password <span className="text-cyan-400">*</span>
                  </label>
                  {confirm && password && confirm === password && !errors.confirm && (
                    <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 size={11} /> Passwords match
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    id="reg-confirm"
                    type={showConfirm ? 'text' : 'password'}
                    value={confirm}
                    autoComplete="new-password"
                    disabled={submitting}
                    onChange={(e) => {
                      setConfirm(e.target.value);
                      if (errors.confirm) setErrors((p) => ({ ...p, confirm: null }));
                    }}
                    placeholder="Re-enter your password"
                    className={`${inputClass(!!errors.confirm)} pl-10 pr-11 disabled:opacity-60`}
                  />
                  <button
                    type="button"
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition focus:outline-none"
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.confirm && (
                  <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-400">
                    <AlertCircle size={12} /> {errors.confirm}
                  </p>
                )}
              </div>

              {/* One-Time Application Location Consent */}
              <div className="rounded-2xl border border-cyan-500/20 bg-[#080d18] p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <div className="rounded-lg bg-cyan-400/10 p-1.5 text-cyan-400 shrink-0 mt-0.5">
                    <MapPin size={15} />
                  </div>
                  <div className="text-xs text-slate-300 space-y-1">
                    <p className="font-semibold text-white">One-Time Scan Location Consent</p>
                    <p className="text-slate-400 leading-relaxed">
                      CyberShield uses your device&apos;s fresh GPS snapshot (<code className="text-cyan-300">maximumAge: 0</code>) only when you submit a scan to log verified scan-time security context (never background tracking, and never to locate scammers).
                    </p>
                  </div>
                </div>

                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    id="location-consent-agree"
                    type="checkbox"
                    checked={locationConsent}
                    disabled={submitting}
                    onChange={(e) => {
                      setLocationConsent(e.target.checked);
                      if (errors.locationConsent) setErrors((p) => ({ ...p, locationConsent: null }));
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-700 bg-slate-800 accent-cyan-400"
                  />
                  <span className="text-xs text-slate-200 leading-relaxed">
                    I give one-time consent for CyberShield to automatically capture a fresh browser GPS coordinate snapshot whenever I click Analyse. <span className="text-cyan-400">*</span>
                  </span>
                </label>

                {errors.locationConsent && (
                  <p role="alert" className="flex items-center gap-1.5 text-xs text-rose-400">
                    <AlertCircle size={12} /> {errors.locationConsent}
                  </p>
                )}

                <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={handleEnableBrowserLocation}
                    disabled={submitting || browserGpsState === 'requesting'}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-400/20 transition disabled:opacity-60"
                  >
                    {browserGpsState === 'requesting' ? (
                      <>
                        <Loader2 size={12} className="animate-spin" /> Checking Browser Location…
                      </>
                    ) : (
                      <>
                        <Navigation size={12} /> Allow Browser Location Now (Optional)
                      </>
                    )}
                  </button>
                  {browserGpsState === 'granted' && (
                    <span className="text-[11px] font-medium text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 size={12} /> Browser GPS Enabled
                    </span>
                  )}
                </div>
                {browserGpsMessage && browserGpsState !== 'granted' && (
                  <p className="text-[11px] text-amber-300 leading-relaxed">{browserGpsMessage}</p>
                )}
              </div>

              {/* Terms checkbox */}
              <div>
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    id="terms-agree"
                    type="checkbox"
                    checked={agreed}
                    disabled={submitting}
                    onChange={(e) => {
                      setAgreed(e.target.checked);
                      if (errors.agreed) setErrors((p) => ({ ...p, agreed: null }));
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-700 bg-slate-800 accent-cyan-400"
                  />
                  <span className="text-sm text-slate-300">
                    I agree to the{' '}
                    <Link
                      to="/terms"
                      className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
                    >
                      Terms of Service
                    </Link>{' '}
                    and{' '}
                    <Link
                      to="/privacy-policy"
                      className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
                    >
                      Privacy Policy
                    </Link>
                  </span>
                </label>
                {errors.agreed && (
                  <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-400">
                    <AlertCircle size={12} /> {errors.agreed}
                  </p>
                )}
              </div>

              {/* Submit */}
              <button
                id="register-submit"
                type="submit"
                disabled={submitting}
                className="mt-2 w-full flex items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 shadow-lg shadow-cyan-400/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Creating account…
                  </>
                ) : (
                  'Create Account'
                )}
              </button>
            </form>

            {/* Footer links */}
            <div className="mt-6 text-center">
              <p className="text-sm text-slate-400">
                Already have an account?{' '}
                <Link to="/login" className="font-semibold text-cyan-400 hover:text-cyan-300 transition">
                  Sign in
                </Link>
              </p>
              <Link
                to="/"
                className="mt-3 block text-xs text-slate-500 hover:text-slate-300 transition"
              >
                ← Return to home page
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
