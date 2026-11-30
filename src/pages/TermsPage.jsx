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
    <div className="min-h-screen bg-[#FAF9F6] text-[#1A202C] flex flex-col">
      <EmergencyBanner />
      <Navbar />

      <main className="flex-1 py-14 px-6">
        <div className="mx-auto max-w-4xl space-y-8">
          <div className="text-center space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#C5DDD5] bg-[#ECF4F1] px-3 py-1 text-xs font-semibold text-[#1F5E4B]">
              <Scale size={13} /> Platform Terms of Use
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-[#1A202C] sm:text-4xl">
              Terms &amp; Conditions
            </h1>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[#4A5568]">
              By creating an account or accessing CyberShield analysis tools, you agree to the responsible use guidelines and disclaimers outlined below.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            {clauses.map(({ icon: Icon, title, body }) => (
              <section
                key={title}
                className="rounded-lg border border-[#E2E4E9] bg-white p-6 space-y-2.5"
              >
                <div className="inline-flex rounded-md border border-[#C5DDD5] bg-[#ECF4F1] p-2 text-[#1F5E4B]">
                  <Icon size={18} />
                </div>
                <h2 className="text-base font-semibold text-[#1A202C]">{title}</h2>
                <p className="text-sm leading-relaxed text-[#4A5568]">{body}</p>
              </section>
            ))}
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to="/privacy-policy"
              className="rounded-lg border border-[#CBD0D8] bg-white px-5 py-2.5 text-sm font-medium text-[#1A202C] hover:bg-[#F3F2EE] transition-colors"
            >
              View Privacy Policy
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1F5E4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17493A] transition-colors"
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
