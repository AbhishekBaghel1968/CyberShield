import { Link } from 'react-router-dom';
import { ShieldCheck, PhoneCall, MailCheck, Compass, ArrowRight } from 'lucide-react';
import EmergencyBanner from '../components/EmergencyBanner';
import Navbar from '../components/Navbar';
import About from '../components/About';
import Footer from '../components/Footer';

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100 flex flex-col">
      <EmergencyBanner />
      <Navbar />

      <main className="flex-1">
        <About />

        {/* Support & Official Escalation Section */}
        <section id="contact" className="border-t border-white/10 bg-[#070b14] py-16 px-6">
          <div className="mx-auto max-w-5xl grid gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-[#0f172a] p-6 space-y-2.5">
              <div className="inline-flex rounded-xl bg-rose-500/15 p-2.5 text-rose-400">
                <PhoneCall size={20} />
              </div>
              <h2 className="text-base font-bold text-white">Immediate Fraud Helpline</h2>
              <p className="text-xs leading-relaxed text-slate-300">
                For live financial cyber fraud or unauthorized bank transfers in India, call National Cyber Crime Helpline <strong className="text-white">1930</strong> immediately and file at{' '}
                <a href="https://cybercrime.gov.in/" target="_blank" rel="noopener noreferrer" className="text-cyan-400 underline">
                  cybercrime.gov.in
                </a>.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0f172a] p-6 space-y-2.5">
              <div className="inline-flex rounded-xl bg-cyan-400/10 p-2.5 text-cyan-400">
                <Compass size={20} />
              </div>
              <h2 className="text-base font-bold text-white">Verified GPS Transparency</h2>
              <p className="text-xs leading-relaxed text-slate-300">
                Scan Location captures your device coordinates via explicit per-scan GPS permission only. Reported Fraud Location is submitted voluntarily by users inside incident reports.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0f172a] p-6 space-y-2.5">
              <div className="inline-flex rounded-xl bg-emerald-400/10 p-2.5 text-emerald-400">
                <MailCheck size={20} />
              </div>
              <h2 className="text-base font-bold text-white">Privacy &amp; Compliance</h2>
              <p className="text-xs leading-relaxed text-slate-300">
                All passwords are hashed, sessions are secured with HttpOnly cookies, and raw OTPs/PINs are never stored.
              </p>
              <Link to="/privacy-policy" className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300">
                Read Privacy Policy <ArrowRight size={13} />
              </Link>
            </div>
          </div>

          <div className="mt-10 text-center">
            <Link
              to="/safety-guide"
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-5 py-2.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-400/20 transition"
            >
              <ShieldCheck size={15} /> Explore Full Cyber Safety Guide
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

