import {
  Link as LinkIcon,
  MessageSquareText,
  Mail,
  QrCode,
  Image as ImageIcon,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Clock,
} from 'lucide-react';

const analysisCardsData = [
  {
    id: 'url',
    icon: LinkIcon,
    title: 'Suspicious URL Analysis',
    badge: 'Active Heuristic Engine',
    badgeType: 'active',
    description:
      'Detects phishing domains, punycode spoofing, suspicious redirection sequences, and credential-harvesting link layouts.',
    color: 'text-cyan-400',
    bg: 'bg-cyan-400/10',
    borderHover: 'hover:border-cyan-400/50',
    details: [
      'Hostname & brand typosquatting signal detection',
      'Evaluation of deceptive query strings and shortened URLs',
      'Transparent risk weights and safety recommendations',
    ],
  },
  {
    id: 'sms',
    icon: MessageSquareText,
    title: 'SMS & Smishing Detection',
    badge: 'Active Heuristic Engine',
    badgeType: 'active',
    description:
      'Analyzes SMS and WhatsApp messages for fraudulent bank alerts, utility disconnection threats, and lottery traps.',
    color: 'text-violet-400',
    bg: 'bg-violet-400/10',
    borderHover: 'hover:border-violet-400/50',
    details: [
      'Extraction of urgency-driven social engineering signals',
      'Flagging unsolicited links and rogue OTP requests',
      'Explainable fraud indicator breakdown',
    ],
  },
  {
    id: 'email',
    icon: Mail,
    title: 'Email Phishing Analysis',
    badge: 'Active Heuristic Engine',
    badgeType: 'active',
    description:
      'Evaluates sender addresses, subject line pressure tactics, and body contents to spot fraudulent masquerades.',
    color: 'text-amber-400',
    bg: 'bg-amber-400/10',
    borderHover: 'hover:border-amber-400/50',
    details: [
      'Sender domain spoofing & free-webmail check',
      'Subject & body social-engineering keyword heuristics',
      'Clear non-retention of private email bodies',
    ],
  },
  {
    id: 'upi',
    icon: QrCode,
    title: 'UPI & QR Payment Scam',
    badge: 'Active Heuristic Engine',
    badgeType: 'active',
    description:
      'Examines fraudulent Virtual Payment Addresses (VPAs), deceptive "receive money" requests, and payment scam phrases.',
    color: 'text-rose-400',
    bg: 'bg-rose-400/10',
    borderHover: 'hover:border-rose-400/50',
    details: [
      'VPA handle structure and spoofed keyword verification',
      'Analysis of deceptive UPI collect requests asking for MPIN',
      'Actionable safety steps before authorizing payment',
    ],
  },
  {
    id: 'screenshot',
    icon: ImageIcon,
    title: 'Screenshot Inspection',
    badge: 'Visual Review Tool',
    badgeType: 'active',
    description:
      'Provides secure browser-based review of payment screenshots alongside optional visible-text heuristic scoring.',
    color: 'text-emerald-400',
    bg: 'bg-emerald-400/10',
    borderHover: 'hover:border-emerald-400/50',
    details: [
      'Client-side image validation & resolution inspection',
      'Manual visual red-flag checklist for payment receipts',
      'Optional text-snippet heuristic check',
    ],
  },
];

export default function AnalysisCards({ onSelectFutureFeature }) {
  return (
    <section id="analyze" className="border-t border-white/10 bg-[#090f1d] py-20">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3.5 py-1 text-xs font-medium text-cyan-400 mb-3">
            <Sparkles size={13} />
            Multi-Vector Protection Suite
          </div>
          <h2 className="text-3xl font-extrabold text-white sm:text-4xl">
            Five Core Threat Analysis Vectors
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            CyberShield helps identify digital fraud indicators across 5 distinct channels using explainable security heuristics.
          </p>
        </div>

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {analysisCardsData.map((item) => {
            const Icon = item.icon;

            return (
              <article
                key={item.id}
                className={`group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#10192d] p-6 sm:p-7 transition-all duration-200 hover:-translate-y-1 ${item.borderHover} shadow-lg shadow-black/20`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <div className={`p-3 rounded-xl ${item.bg} ${item.color}`}>
                      <Icon size={24} />
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle2 size={12} />
                      {item.badge}
                    </span>
                  </div>

                  {/* Title & Description */}
                  <h3 className="text-xl font-bold text-white group-hover:text-cyan-300 transition-colors">
                    {item.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-300">
                    {item.description}
                  </p>

                  {/* Technical capabilities list */}
                  <div className="mt-5 border-t border-slate-800/80 pt-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      Key Evaluation Factors:
                    </p>
                    <ul className="space-y-1.5 text-xs text-slate-400">
                      {item.details.map((detail, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-cyan-400 font-bold shrink-0">•</span>
                          <span>{detail}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Card Action Link/Button */}
                <div className="mt-6 pt-4 border-t border-slate-800/80">
                  {isActive ? (
                    <a
                      href="#email-analysis"
                      className="inline-flex items-center justify-between w-full rounded-xl bg-cyan-400/10 hover:bg-cyan-400/20 px-4 py-2.5 text-xs font-semibold text-cyan-300 transition-colors"
                    >
                      <span>Open Interactive Demo Form</span>
                      <ArrowRight size={14} className="transition group-hover:translate-x-1" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectFutureFeature(item)}
                      className="inline-flex items-center justify-between w-full rounded-xl border border-slate-700 bg-slate-900/60 hover:border-slate-500 hover:bg-slate-800/80 px-4 py-2.5 text-xs font-medium text-slate-300 hover:text-white transition-colors"
                    >
                      <span>View Technical Roadmap</span>
                      <ArrowRight size={14} className="transition group-hover:translate-x-1" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
