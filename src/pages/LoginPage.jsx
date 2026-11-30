/**
 * CyberShield Phase 4 — Login Page
 *
 * Connects to the real POST /api/auth/login endpoint via AuthContext.
 * On success: redirects to /admin (admin role) or /dashboard (user role).
 * Already-authenticated users are redirected immediately to their dashboard.
 *
 * Security notes:
 *  - Error messages are intentionally generic (prevent email enumeration).
 *  - JWT is stored in an HttpOnly cookie — never in localStorage or state.
 *  - The login button is disabled during the API call to prevent double-submit.
 */

import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import EmergencyBanner from '../components/EmergencyBanner';
import { useAuth } from '../context/AuthContext';

function inputClass(hasError) {
  return `w-full rounded-lg border bg-white px-4 py-2.5 text-sm text-[#1A202C] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 transition-colors ${
    hasError
      ? 'border-[#C94A4A] focus:border-[#A62626] focus:ring-[#A62626]/15'
      : 'border-[#CBD0D8] focus:border-[#1F5E4B] focus:ring-[#1F5E4B]/15'
  }`;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading, login } = useAuth();

  const rawRedirect = searchParams.get('redirect') || '';
  const safeRedirect = ['/scanner', '/dashboard'].includes(rawRedirect) ? rawRedirect : null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Redirect already-authenticated users away from the login page
  useEffect(() => {
    if (!authLoading && user) {
      const target = safeRedirect || (user.role === 'admin' ? '/admin' : '/dashboard');
      navigate(target, { replace: true });
    }
  }, [user, authLoading, navigate, safeRedirect]);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function validate() {
    const errs = {};
    if (!email.trim()) errs.email = 'Email address is required.';
    else if (!emailRegex.test(email.trim()))
      errs.email = 'Please enter a valid email address.';
    if (!password) errs.password = 'Password is required.';
    return errs;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setApiError('');

    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const loggedUser = await login(email.trim().toLowerCase(), password);
      const target = safeRedirect || (loggedUser.role === 'admin' ? '/admin' : '/dashboard');
      navigate(target, { replace: true });
    } catch (err) {
      // Show generic message for auth failures — don't reveal whether the
      // email exists or whether the password was wrong.
      if (err.status === 401 || err.status === 422) {
        setApiError('Invalid email or password. Please try again.');
      } else if (err.status === 429) {
        setApiError('Too many login attempts. Please wait 15 minutes and try again.');
      } else if (err.status === 503) {
        setApiError('Service is temporarily unavailable. Please try again shortly.');
      } else {
        setApiError(err.message ?? 'An unexpected error occurred. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1A202C] flex flex-col">
      <EmergencyBanner />

      {/* Top bar */}
      <header className="border-b border-[#E2E4E9] bg-white px-6 py-3.5">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link
            to="/"
            className="flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B] rounded-lg"
          >
            <div className="rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] p-2 text-[#1F5E4B] transition-colors group-hover:bg-[#DFEBE6]">
              <ShieldCheck size={20} />
            </div>
            <span className="text-lg font-bold tracking-tight text-[#1A202C]">
              Cyber<span className="text-[#1F5E4B]">Shield</span>
            </span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4A5568] hover:text-[#1F5E4B] transition-colors"
          >
            <ArrowLeft size={15} /> Back to Home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-14">
        <div className="w-full max-w-md">
          <div className="rounded-xl border border-[#E2E4E9] bg-white p-8">

            {/* Header */}
            <div className="mb-7 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] text-[#1F5E4B]">
                <Lock size={22} />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[#1A202C]">Welcome back</h1>
              <p className="mt-1.5 text-sm text-[#6B7280]">
                Sign in to your CyberShield account
              </p>
            </div>

            {/* API error banner */}
            {apiError && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-2.5 rounded-lg border border-[#EFC5C5] bg-[#FDF2F2] px-4 py-3 text-sm text-[#A62626]"
              >
                <AlertCircle size={16} className="mt-0.5 shrink-0 text-[#A62626]" />
                <span>{apiError}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              {/* Email */}
              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-[#1A202C]">
                  Email Address <span className="text-[#1F5E4B]">*</span>
                </label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280]" />
                  <input
                    id="login-email"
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
                  <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-[#A62626]">
                    <AlertCircle size={12} /> {errors.email}
                  </p>
                )}
              </div>

              {/* Password */}
              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium text-[#1A202C]">
                  Password <span className="text-[#1F5E4B]">*</span>
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280]" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    autoComplete="current-password"
                    disabled={submitting}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setApiError('');
                      if (errors.password) setErrors((p) => ({ ...p, password: null }));
                    }}
                    placeholder="Enter your password"
                    className={`${inputClass(!!errors.password)} pl-10 pr-11 disabled:opacity-60`}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1A202C] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#1F5E4B] rounded"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && (
                  <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-[#A62626]">
                    <AlertCircle size={12} /> {errors.password}
                  </p>
                )}
              </div>

              {/* Submit */}
              <button
                id="login-submit"
                type="submit"
                disabled={submitting}
                className="mt-2 w-full flex items-center justify-center gap-2 rounded-lg bg-[#1F5E4B] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#17493A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B] disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Signing in…
                  </>
                ) : (
                  'Sign In'
                )}
              </button>
            </form>

            {/* Footer links */}
            <div className="mt-6 text-center">
              <p className="text-sm text-[#4A5568]">
                Don&apos;t have an account?{' '}
                <Link to="/register" className="font-semibold text-[#1F5E4B] hover:text-[#17493A] transition-colors">
                  Create one
                </Link>
              </p>
              <Link
                to="/"
                className="mt-3 block text-xs text-[#6B7280] hover:text-[#1A202C] transition-colors"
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
