import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, ExternalLink, PhoneCall } from 'lucide-react';

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-[#E2E4E9] bg-[#F3F2EE] text-[#4A5568]">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <div className="grid gap-8 md:grid-cols-12 items-start">
          {/* Brand & Platform Info */}
          <div className="md:col-span-5 space-y-3">
            <Link to="/" className="flex items-center gap-2.5 w-fit">
              <div className="rounded-lg bg-[#ECF4F1] border border-[#C5DDD5] p-2 text-[#1F5E4B]">
                <ShieldCheck size={20} />
              </div>
              <span className="text-lg font-bold text-[#1A202C] tracking-tight">
                Cyber<span className="text-[#1F5E4B]">Shield</span>
              </span>
            </Link>
            <p className="max-w-md text-xs leading-relaxed text-[#4A5568]">
              AI-assisted digital fraud analysis and risk guidance platform using explainable security heuristics to evaluate phishing links, scam SMS/WhatsApp alerts, fraudulent emails, UPI payment traps, and deceptive screenshots.
            </p>
            <div className="inline-flex items-center gap-2 text-xs text-[#6B7280]">
              <Lock size={12} className="text-[#1F5E4B] shrink-0" />
              Zero credential retention · Explainable risk indicators
            </div>
            <div className="flex items-center gap-2 text-xs text-[#A62626] pt-1">
              <PhoneCall size={12} className="text-[#A62626] shrink-0" />
              Emergency Cyber Fraud Helpline (India): <strong className="text-[#1A202C]">1930</strong> ·{' '}
              <a
                href="https://cybercrime.gov.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-[#1F5E4B]"
              >
                cybercrime.gov.in
              </a>
            </div>
          </div>

          {/* Platform Navigation */}
          <div className="md:col-span-3 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1A202C]">
              Platform
            </p>
            <ul className="space-y-1.5 text-xs">
              <li><Link to="/" className="hover:text-[#1F5E4B] transition-colors">Home</Link></li>
              <li><Link to="/scanner" className="hover:text-[#1F5E4B] transition-colors">Threat Scanner</Link></li>
              <li><Link to="/about" className="hover:text-[#1F5E4B] transition-colors">About CyberShield</Link></li>
              <li>
                <Link to="/safety-guide" className="hover:text-[#1F5E4B] transition-colors">
                  Cyber Safety Guide
                </Link>
              </li>
              <li>
                <a
                  href="https://cybercrime.gov.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#1F5E4B] transition-colors inline-flex items-center gap-1"
                >
                  National Cyber Crime Portal <ExternalLink size={10} />
                </a>
              </li>
            </ul>
          </div>

          {/* Account & Legal */}
          <div className="md:col-span-4 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1A202C]">
                  Account
                </p>
                <ul className="space-y-1.5 text-xs">
                  <li><Link to="/login" className="hover:text-[#1F5E4B] transition-colors">Sign In</Link></li>
                  <li><Link to="/register" className="hover:text-[#1F5E4B] transition-colors">Create Account</Link></li>
                  <li><Link to="/dashboard" className="hover:text-[#1F5E4B] transition-colors">User Dashboard</Link></li>
                </ul>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1A202C]">
                  Privacy &amp; Legal
                </p>
                <ul className="space-y-1.5 text-xs">
                  <li>
                    <Link to="/privacy-policy" className="hover:text-[#1F5E4B] transition-colors">
                      Privacy Policy
                    </Link>
                  </li>
                  <li>
                    <Link to="/terms" className="hover:text-[#1F5E4B] transition-colors">
                      Terms &amp; Conditions
                    </Link>
                  </li>
                  <li>
                    <Link to="/about#contact" className="hover:text-[#1F5E4B] transition-colors">
                      Support &amp; Disclaimer
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 pt-6 border-t border-[#E2E4E9] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6B7280]">
          <p>
            © {currentYear} CyberShield Digital Safety Platform. Built for safer digital transactions.
          </p>
          <p className="text-center sm:text-right">
            Risk scores are informational indicators — always verify through official channels.
          </p>
        </div>
      </div>
    </footer>
  );
}
