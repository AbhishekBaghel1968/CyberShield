import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  ScanSearch,
  Link as LinkIcon,
  MessageSquareText,
  Mail,
  QrCode,
  Image as ImageIcon,
  ArrowRight,
  LockKeyhole,
  Activity,
  Sparkles,
  Navigation,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Hero() {
  const { user } = useAuth();
  const scanTarget = user ? '#scanner' : '/scanner';

  return (
    <section id="home" className="relative overflow-hidden pt-8 pb-16 lg:py-24">
      {/* Background ambient light effects */}
      <div className="pointer-events-none absolute left-1/2 top-0 h-96 w-96 -translate-x-1/2 rounded-full bg-cyan-500/10 blur-3xl" />
      <div className="pointer-events-none absolute right-1/4 top-1/3 h-72 w-72 rounded-full bg-blue-600/10 blur-3xl" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 lg:grid-cols-12 lg:gap-8">
        {/* Left Column: Hero Copy */}
        <div className="lg:col-span-7">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-400/10 px-4 py-1.5 text-xs font-medium text-cyan-300 sm:text-sm">
            <Activity size={15} className="text-cyan-400 animate-pulse" />
            AI-Assisted Digital Fraud Detection &amp; Risk Analysis
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.15]">
            Detect Fraud.{' '}
            <span className="bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
              Stay One Step Ahead.
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            CyberShield protects against emerging cyber threats by evaluating suspicious links, phishing emails, smishing messages, fraudulent UPI IDs, and deceptive screenshots using explainable security heuristics before you take action.
          </p>

          {/* Action CTAs */}
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              to={user ? '/scanner' : '/login?redirect=/scanner'}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-6 py-3.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-400/20 transition-all hover:bg-cyan-300 hover:shadow-cyan-400/30"
            >
              {user ? 'Open Threat Scanner' : 'Sign In to Scan'} <ArrowRight size={17} />
            </Link>

            {!user ? (
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/40 px-6 py-3.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white"
              >
                Create Free Account
              </Link>
            ) : (
              <Link
                to={user.role === 'admin' ? '/admin' : '/dashboard'}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/40 px-6 py-3.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white"
              >
                Go to Dashboard
              </Link>
            )}

            <Link
              to="/safety-guide"
              className="inline-flex items-center gap-2 rounded-xl border border-transparent px-4 py-3.5 text-sm font-medium text-cyan-300 transition-colors hover:text-cyan-200"
            >
              Safety Guide →
            </Link>
          </div>

          {/* Trust points */}
          <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-xs text-slate-400 sm:text-sm">
            <span className="inline-flex items-center gap-2">
              <LockKeyhole size={16} className="text-cyan-400" />
              Account-protected scanning
            </span>
            <span className="inline-flex items-center gap-2">
              <Navigation size={16} className="text-cyan-400" />
              Per-scan fresh GPS verification
            </span>
            <span className="inline-flex items-center gap-2">
              <Sparkles size={16} className="text-cyan-400" />
              Explainable risk metrics
            </span>
          </div>
        </div>

        {/* Right Column: Interactive Risk Center Overview Card */}
        <div className="lg:col-span-5">
          <div className="relative mx-auto w-full max-w-md rounded-3xl border border-cyan-500/20 bg-[#0d1629] p-6 shadow-2xl shadow-cyan-950/40 sm:p-7">
            {/* Widget Top Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Five-Vector Defense
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-white">
                  Risk Analysis Hub
                </h2>
              </div>
              <div className="rounded-xl bg-cyan-400/10 p-2.5 text-cyan-400">
                <ScanSearch size={22} />
              </div>
            </div>

            {/* Central Summary */}
            <div className="my-5 rounded-2xl border border-dashed border-cyan-400/30 bg-cyan-400/[0.04] p-4 text-center">
              <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-400">
                <ShieldCheck size={24} />
              </div>
              <p className="text-sm font-semibold text-slate-100">
                Explainable Security Heuristics
              </p>
              <p className="mt-1 text-xs text-slate-400 leading-normal">
                Sign in to inspect suspicious links, messages, emails, UPI handles, or screenshots with verified per-scan GPS security logging.
              </p>
            </div>

            {/* Quick-Access 5-Vector Launcher */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-400 px-1">
                Supported Analysis Channels:
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { icon: LinkIcon, title: 'URL Scanner', sub: 'Phishing & Typosquatting', color: 'text-cyan-400', tab: 'url' },
                  { icon: MessageSquareText, title: 'SMS / WhatsApp', sub: 'Smishing & OTP Traps', color: 'text-violet-400', tab: 'sms' },
                  { icon: Mail, title: 'Email Scanner', sub: 'Spoofing & Urgency', color: 'text-amber-400', tab: 'email' },
                  { icon: QrCode, title: 'UPI & Payment', sub: 'VPA & Collect Scams', color: 'text-rose-400', tab: 'upi' },
                ].map(({ icon: Icon, title, sub, color, tab }) => (
                  <Link
                    key={tab}
                    to={user ? `/scanner?tab=${tab}` : scanTarget}
                    className="group flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-2.5 text-left transition hover:border-cyan-400/40 hover:bg-slate-800/70"
                  >
                    <Icon size={16} className={`shrink-0 ${color}`} />
                    <div className="overflow-hidden">
                      <p className="font-semibold text-slate-100 group-hover:text-cyan-300 truncate">
                        {title}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">{sub}</p>
                    </div>
                  </Link>
                ))}
              </div>

              <Link
                to={user ? '/scanner?tab=screenshot' : scanTarget}
                className="w-full flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2.5 text-left transition hover:border-emerald-400/40 hover:bg-slate-800/70"
              >
                <div className="flex items-center gap-2">
                  <ImageIcon size={15} className="text-emerald-400" />
                  <span className="text-xs font-medium text-slate-200">
                    Screenshot Inspection
                  </span>
                </div>
                <span className="text-[11px] text-emerald-300 font-medium">Review UI &rarr;</span>
              </Link>
            </div>

            <p className="mt-4 text-center text-[11px] text-slate-400">
              Zero credentials stored · Authenticated scan history
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
