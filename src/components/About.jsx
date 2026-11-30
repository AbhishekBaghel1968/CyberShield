import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, Cpu, Eye, ArrowRight, MapPin } from 'lucide-react';

export default function About() {
  const pillars = [
    {
      icon: ShieldCheck,
      title: 'Five-Vector Threat Evaluation',
      description:
        'Evaluates suspicious URLs, smishing SMS/WhatsApp texts, phishing emails, fraudulent UPI collect requests, and payment screenshots before you click or pay.',
    },
    {
      icon: Eye,
      title: 'Explainable Security Heuristics',
      description:
        'Uses transparent, deterministic inspection rules that show exact risk indicators and weights rather than opaque black-box guesses.',
    },
    {
      icon: Lock,
      title: 'Privacy & Consent Boundaries',
      description:
        'Passwords, UPI PINs, and OTPs are never stored. Every scan requires account sign-in and fresh per-scan GPS permission with clear policy controls.',
    },
  ];

  return (
    <section id="about" className="border-t border-white/10 bg-[#080e1b] py-20">
      <div className="mx-auto max-w-7xl px-6">
        {/* About Section Header */}
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3.5 py-1 text-xs font-medium text-cyan-400 mb-3">
            <Cpu size={13} />
            Explainable Fraud Risk Platform
          </div>
          <h2 className="text-3xl font-extrabold text-white sm:text-4xl">
            About CyberShield
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            CyberShield is an AI-assisted fraud analysis and cyber safety platform built to help individuals recognize deceptive phishing links, social engineering scams, and payment fraud before financial loss occurs.
          </p>
        </div>

        {/* 3 Pillars Grid */}
        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {pillars.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <div
                key={idx}
                className="rounded-2xl border border-white/10 bg-[#10192d] p-6 sm:p-7 shadow-lg transition-transform hover:-translate-y-1"
              >
                <div className="mb-4 inline-flex rounded-xl bg-cyan-400/10 p-3 text-cyan-400">
                  <Icon size={24} />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">
                  {pillar.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-300">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* Location Distinction Transparency Card */}
        <div className="mt-8 rounded-2xl border border-slate-800 bg-[#0d1629] p-6 flex flex-col sm:flex-row items-start gap-4">
          <div className="rounded-xl bg-cyan-400/10 p-3 text-cyan-400 shrink-0">
            <MapPin size={22} />
          </div>
          <div className="text-sm text-slate-300 space-y-1">
            <h3 className="font-bold text-white">
              Transparent Location Architecture: Scan Location vs. Reported Fraud Location
            </h3>
            <p className="text-xs leading-relaxed text-slate-400">
              CyberShield strictly separates your verified device <strong className="text-slate-200">Scan Location</strong> (captured via fresh browser GPS permission at scan time) from optional <strong className="text-slate-200">Reported Fraud Location</strong> metadata submitted inside fraud incident reports. Scan GPS records only where the check was performed — it never identifies a remote scammer&apos;s location.
            </p>
          </div>
        </div>

        {/* Callout Banner */}
        <div className="mt-10 rounded-3xl border border-cyan-400/20 bg-gradient-to-r from-cyan-950/30 via-[#0d1629] to-blue-950/30 p-8 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Proactive Cyber Hygiene
            </span>
            <h3 className="mt-1 text-2xl font-bold text-white">
              Think Before You Click. Inspect Before You Pay.
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Create your free CyberShield account to inspect suspicious communications, maintain an isolated personal scan log, and submit structured fraud incident reports when needed.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/scanner"
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-6 py-3.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-400/20 hover:bg-cyan-300 transition-all"
            >
              Start Scanning <ArrowRight size={16} />
            </Link>
            <Link
              to="/about"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 px-5 py-3.5 text-sm font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white transition"
            >
              Read Full Architecture
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
