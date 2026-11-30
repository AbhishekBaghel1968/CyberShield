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
    <section id="home" className="relative pt-10 pb-16 lg:py-20 border-b border-[#E2E4E9] bg-[#FAF9F6]">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 lg:grid-cols-12 lg:gap-10">
        {/* Left Column: Hero Copy */}
        <div className="lg:col-span-7">
          <div className="mb-6 inline-flex items-center gap-2 rounded-md border border-[#C5DDD5] bg-[#ECF4F1] px-3.5 py-1.5 text-xs font-medium text-[#1F5E4B] sm:text-sm">
            <Activity size={15} className="text-[#1F5E4B]" />
            AI-Assisted Digital Fraud Detection &amp; Risk Analysis
          </div>

          <h1 className="text-4xl font-bold tracking-tight text-[#1A202C] sm:text-5xl lg:text-[3.35rem] leading-[1.12]">
            Detect Fraud.{' '}
            <span className="text-[#1F5E4B]">
              Stay One Step Ahead.
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#4A5568] sm:text-lg">
            CyberShield protects against emerging cyber threats by evaluating suspicious links, phishing emails, smishing messages, fraudulent UPI IDs, and deceptive screenshots using explainable security heuristics before you take action.
          </p>

          {/* Action CTAs */}
          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              to={user ? '/scanner' : '/login?redirect=/scanner'}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1F5E4B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#17493A]"
            >
              {user ? 'Open Threat Scanner' : 'Sign In to Scan'} <ArrowRight size={17} />
            </Link>

            {!user ? (
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-lg border border-[#CBD0D8] bg-white px-5 py-3 text-sm font-medium text-[#1A202C] transition-colors hover:bg-[#F3F2EE]"
              >
                Create Free Account
              </Link>
            ) : (
              <Link
                to={user.role === 'admin' ? '/admin' : '/dashboard'}
                className="inline-flex items-center gap-2 rounded-lg border border-[#CBD0D8] bg-white px-5 py-3 text-sm font-medium text-[#1A202C] transition-colors hover:bg-[#F3F2EE]"
              >
                Go to Dashboard
              </Link>
            )}

            <Link
              to="/safety-guide"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-3 text-sm font-medium text-[#2B4C7E] transition-colors hover:text-[#1E375C] hover:underline underline-offset-4"
            >
              Safety Guide →
            </Link>
          </div>

          {/* Trust points */}
          <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-xs text-[#4A5568] sm:text-sm">
            <span className="inline-flex items-center gap-2">
              <LockKeyhole size={16} className="text-[#1F5E4B]" />
              Account-protected scanning
            </span>
            <span className="inline-flex items-center gap-2">
              <Navigation size={16} className="text-[#1F5E4B]" />
              Per-scan fresh GPS verification
            </span>
            <span className="inline-flex items-center gap-2">
              <Sparkles size={16} className="text-[#1F5E4B]" />
              Explainable risk metrics
            </span>
          </div>
        </div>

        {/* Right Column: Interactive Risk Center Overview Card */}
        <div className="lg:col-span-5">
          <div className="mx-auto w-full max-w-md rounded-xl border border-[#E2E4E9] bg-white p-6 sm:p-7">
            {/* Widget Top Header */}
            <div className="flex items-center justify-between border-b border-[#E2E4E9] pb-4">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Five-Vector Defense
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-[#1A202C]">
                  Risk Analysis Hub
                </h2>
              </div>
              <div className="rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] p-2.5 text-[#1F5E4B]">
                <ScanSearch size={20} />
              </div>
            </div>

            {/* Central Summary */}
            <div className="my-5 rounded-lg border border-[#E2E4E9] bg-[#F3F2EE] p-4 text-center">
              <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-lg border border-[#C5DDD5] bg-white text-[#1F5E4B]">
                <ShieldCheck size={20} />
              </div>
              <p className="text-sm font-semibold text-[#1A202C]">
                Explainable Security Heuristics
              </p>
              <p className="mt-1 text-xs text-[#4A5568] leading-normal">
                Sign in to inspect suspicious links, messages, emails, UPI handles, or screenshots with verified per-scan GPS security logging.
              </p>
            </div>

            {/* Quick-Access 5-Vector Launcher */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#6B7280] px-0.5">
                Supported Analysis Channels:
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { icon: LinkIcon, title: 'URL Scanner', sub: 'Phishing & Typosquatting', color: 'text-[#1F5E4B]', tab: 'url' },
                  { icon: MessageSquareText, title: 'SMS / WhatsApp', sub: 'Smishing & OTP Traps', color: 'text-[#2B4C7E]', tab: 'sms' },
                  { icon: Mail, title: 'Email Scanner', sub: 'Spoofing & Urgency', color: 'text-[#9A5B13]', tab: 'email' },
                  { icon: QrCode, title: 'UPI & Payment', sub: 'VPA & Collect Scams', color: 'text-[#A62626]', tab: 'upi' },
                ].map(({ icon: Icon, title, sub, color, tab }) => (
                  <Link
                    key={tab}
                    to={user ? `/scanner?tab=${tab}` : scanTarget}
                    className="group flex items-center gap-2.5 rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] p-2.5 text-left transition-colors hover:border-[#CBD0D8] hover:bg-[#F3F2EE]"
                  >
                    <Icon size={16} className={`shrink-0 ${color}`} />
                    <div className="overflow-hidden">
                      <p className="font-semibold text-[#1A202C] group-hover:text-[#1F5E4B] truncate">
                        {title}
                      </p>
                      <p className="text-[10px] text-[#6B7280] truncate">{sub}</p>
                    </div>
                  </Link>
                ))}
              </div>

              <Link
                to={user ? '/scanner?tab=screenshot' : scanTarget}
                className="w-full flex items-center justify-between rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] px-3 py-2.5 text-left transition-colors hover:border-[#CBD0D8] hover:bg-[#F3F2EE]"
              >
                <div className="flex items-center gap-2">
                  <ImageIcon size={15} className="text-[#1F5E4B]" />
                  <span className="text-xs font-medium text-[#1A202C]">
                    Screenshot Inspection
                  </span>
                </div>
                <span className="text-[11px] text-[#1F5E4B] font-semibold">Review UI &rarr;</span>
              </Link>
            </div>

            <p className="mt-4 text-center text-[11px] text-[#6B7280]">
              Zero credentials stored · Authenticated scan history
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
