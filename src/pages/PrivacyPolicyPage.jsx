import { Link } from 'react-router-dom';
import { Lock, MapPin, ShieldCheck, FileText, AlertTriangle, EyeOff, ArrowRight } from 'lucide-react';
import EmergencyBanner from '../components/EmergencyBanner';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

export default function PrivacyPolicyPage() {
  const sections = [
    {
      icon: ShieldCheck,
      title: '1. Data We Collect & What We Never Retain',
      items: [
        'Account information: full name, email address, securely hashed password (bcrypt), and account role.',
        'Scan metadata: scan channel (URL, SMS, Email, UPI), risk score, matched explainable rule indicators, and a short non-sensitive summary (such as hostname or sender domain).',
        'Zero sensitive credential retention: CyberShield NEVER asks for or stores bank passwords, UPI MPINs, ATM PINs, CVVs, or OTP codes.',
        'Optional fraud incident reports: incident category, city/state/country, date, safe reference ID, and user-written narrative.',
      ],
    },
    {
      icon: MapPin,
      title: '2. Mandatory Fresh GPS Permission & Location Separation',
      items: [
        'Fresh GPS permission before every scan: When initiating any scan, your browser prompts for a fresh device GPS capture (maximumAge: 0). Denied, unavailable, or timed-out GPS blocks scan execution cleanly.',
        'No background or continuous tracking: CyberShield never runs watchPosition() or background location listeners.',
        'Geo-IP fallback never bypasses denied GPS permission.',
        'Scan Location vs. Reported Fraud Location: Scan Location reflects only the device point from which you ran a scan. Optional Reported Fraud Location records reflect only where a user reports a scam occurred and are labeled "Reported by user — not independently verified." Scan GPS never locates a remote fraudster.',
      ],
    },
    {
      icon: EyeOff,
      title: '3. Access Control, Isolation & Cookies',
      items: [
        'Authentication uses signed JWT tokens inside HttpOnly cookies to protect against script-based token theft.',
        'Strict account ownership isolation prevents any standard user from viewing another user\'s scan history, scan locations, or fraud incident reports.',
        'Authorized CyberShield administrators can inspect anonymized/operational platform telemetry and submitted incident reports solely for threat monitoring and platform safety.',
      ],
    },
    {
      icon: FileText,
      title: '4. Data Retention & Limitation of Analysis',
      items: [
        'Heuristic risk scores are informational indicators based on explainable security patterns — they do not guarantee a communication is safe or constitute legal proof of fraud.',
        'For cyber crime investigation or financial recovery, contact official authorities immediately via 1930 or https://cybercrime.gov.in/.',
      ],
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
              <Lock size={13} /> Privacy &amp; Telemetry Policy
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-[#1A202C] sm:text-4xl">
              CyberShield Privacy Policy
            </h1>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[#4A5568]">
              Last updated: {new Date().getFullYear()}. Learn how CyberShield protects your privacy, enforces per-scan GPS permission, and isolates personal scan and fraud report records.
            </p>
          </div>

          <div className="space-y-5">
            {sections.map(({ icon: Icon, title, items }) => (
              <section
                key={title}
                className="rounded-lg border border-[#E2E4E9] bg-white p-6 sm:p-7 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-md border border-[#C5DDD5] bg-[#ECF4F1] p-2 text-[#1F5E4B]">
                    <Icon size={18} />
                  </div>
                  <h2 className="text-lg font-semibold text-[#1A202C]">{title}</h2>
                </div>
                <ul className="space-y-2 text-sm text-[#4A5568] list-disc pl-5 leading-relaxed">
                  {items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div className="rounded-lg border border-[#EED7B4] bg-[#FDF6EC] p-5 flex items-start gap-3 text-xs text-[#9A5B13]">
            <AlertTriangle size={18} className="text-[#9A5B13] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#1A202C]">Need to report an active cyber financial scam?</p>
              <p className="mt-1 text-[#4A5568] leading-relaxed">
                CyberShield is not a replacement for law enforcement. Call <strong className="text-[#1A202C]">1930</strong> or submit an official complaint at{' '}
                <a href="https://cybercrime.gov.in/" target="_blank" rel="noopener noreferrer" className="underline text-[#1F5E4B] font-medium">
                  cybercrime.gov.in
                </a>
                .
              </p>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to="/terms"
              className="rounded-lg border border-[#CBD0D8] bg-white px-5 py-2.5 text-sm font-medium text-[#1A202C] hover:bg-[#F3F2EE] transition-colors"
            >
              Read Terms &amp; Conditions
            </Link>
            <Link
              to="/scanner"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1F5E4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17493A] transition-colors"
            >
              Go to Scanner <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
