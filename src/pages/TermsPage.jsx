import { Link } from 'react-router-dom';
import { Scale, ShieldAlert, LockKeyhole, CheckCircle2, ArrowRight } from 'lucide-react';
import EmergencyBanner from '../components/EmergencyBanner';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

export default function TermsPage() {
  const clauses = [
    {
      icon: CheckCircle2,
      title: '1. Platform Purpose & Authorized Use',
      body: 'CyberShield provides AI-assisted explainable fraud heuristic analysis and educational safety guidance for personal cyber hygiene and fraud awareness. You agree to use the platform strictly for lawful evaluation of suspicious links, messages, emails, UPI identifiers, and payment screenshots.',
    },
    {
      icon: LockKeyhole,
      title: '2. Account Registration & Per-Scan GPS Requirement',
      body: 'Executing scans and accessing personal scan history requires a registered, authenticated CyberShield account. Automated account creation, unauthorized scraping, or tampering with API payloads is strictly prohibited. Each scan requires active browser GPS location permission prior to execution.',
    },
    {
      icon: ShieldAlert,
      title: '3. Heuristic Limitations & No Warranty',
      body: 'Risk scores and risk category labels ("Low Risk Indicators", "Suspicious", "High Risk Indicators") reflect pattern-based heuristic checks, NOT deterministic guarantees or legal proof. Zero matched indicators never guarantee a message, domain, or payment address is legitimate.',
    },
    {
      icon: Scale,
      title: '4. User-Submitted Incident Reports & Location Disclaimers',
      body: 'Reported Fraud Locations submitted inside incident reports reflect unverified user statements ("Reported by user — not independently verified") and remain strictly distinct from device Scan Location coordinates. Never submit confidential PINs, OTPs, CVVs, or passwords in any field.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100 flex flex-col">
      <EmergencyBanner />
      <Navbar />

      <main className="flex-1 py-16 px-6">
        <div className="mx-auto max-w-4xl space-y-8">
          <div className="text-center space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3.5 py-1 text-xs font-semibold text-cyan-300">
              <Scale size={13} /> Platform Terms of Use
            </span>
            <h1 className="text-3xl font-extrabold text-white sm:text-4xl">
              Terms &amp; Conditions
            </h1>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-slate-300">
              By creating an account or accessing CyberShield analysis tools, you agree to the responsible use guidelines and disclaimers outlined below.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            {clauses.map(({ icon: Icon, title, body }) => (
              <section
                key={title}
                className="rounded-2xl border border-white/10 bg-[#0f172a] p-6 space-y-2.5"
              >
                <div className="inline-flex rounded-xl bg-cyan-400/10 p-2.5 text-cyan-400">
                  <Icon size={20} />
                </div>
                <h2 className="text-base font-bold text-white">{title}</h2>
                <p className="text-sm leading-relaxed text-slate-300">{body}</p>
              </section>
            ))}
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to="/privacy-policy"
              className="rounded-xl border border-slate-700 bg-slate-900/60 px-5 py-2.5 text-sm font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white transition"
            >
              View Privacy Policy
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-300 transition"
            >
              Create Free Account <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

