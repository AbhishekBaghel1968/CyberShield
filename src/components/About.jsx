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
    <section id="about" className="border-t border-[#E2E4E9] bg-[#F3F2EE] py-20">
      <div className="mx-auto max-w-7xl px-6">
        {/* About Section Header */}
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#C5DDD5] bg-[#ECF4F1] px-3 py-1 text-xs font-medium text-[#1F5E4B] mb-3">
            <Cpu size={13} />
            Explainable Fraud Risk Platform
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-[#1A202C] sm:text-4xl">
            About CyberShield
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#4A5568]">
            CyberShield is an AI-assisted fraud analysis and cyber safety platform built to help individuals recognize deceptive phishing links, social engineering scams, and payment fraud before financial loss occurs.
          </p>
        </div>

        {/* 3 Pillars Grid */}
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {pillars.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <div
                key={idx}
                className="rounded-lg border border-[#E2E4E9] bg-white p-6 sm:p-7 transition-colors hover:border-[#CBD0D8]"
              >
                <div className="mb-4 inline-flex rounded-md border border-[#C5DDD5] bg-[#ECF4F1] p-2.5 text-[#1F5E4B]">
                  <Icon size={22} />
                </div>
                <h3 className="text-lg font-semibold text-[#1A202C] mb-2">
                  {pillar.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#4A5568]">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* Location Distinction Transparency Card */}
        <div className="mt-8 rounded-lg border border-[#E2E4E9] bg-white p-6 flex flex-col sm:flex-row items-start gap-4">
          <div className="rounded-md border border-[#C5DDD5] bg-[#ECF4F1] p-2.5 text-[#1F5E4B] shrink-0">
            <MapPin size={20} />
          </div>
          <div className="text-sm text-[#4A5568] space-y-1">
            <h3 className="font-semibold text-[#1A202C]">
              Transparent Location Architecture: Scan Location vs. Reported Fraud Location
            </h3>
            <p className="text-xs leading-relaxed text-[#6B7280]">
              CyberShield strictly separates your verified device <strong className="text-[#1A202C]">Scan Location</strong> (captured via fresh browser GPS permission at scan time) from optional <strong className="text-[#1A202C]">Reported Fraud Location</strong> metadata submitted inside fraud incident reports. Scan GPS records only where the check was performed — it never identifies a remote scammer&apos;s location.
            </p>
          </div>
        </div>

        {/* Callout Banner */}
        <div className="mt-8 rounded-lg border border-[#E2E4E9] bg-white p-8 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#1F5E4B]">
              Proactive Cyber Hygiene
            </span>
            <h3 className="mt-1 text-2xl font-bold text-[#1A202C]">
              Think Before You Click. Inspect Before You Pay.
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5568]">
              Create your free CyberShield account to inspect suspicious communications, maintain an isolated personal scan log, and submit structured fraud incident reports when needed.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/scanner"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1F5E4B] px-5 py-3 text-sm font-semibold text-white hover:bg-[#17493A] transition-colors"
            >
              Start Scanning <ArrowRight size={16} />
            </Link>
            <Link
              to="/about"
              className="inline-flex items-center gap-2 rounded-lg border border-[#CBD0D8] bg-[#FAF9F6] px-5 py-3 text-sm font-medium text-[#1A202C] hover:bg-[#F3F2EE] transition-colors"
            >
              Read Full Architecture
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
