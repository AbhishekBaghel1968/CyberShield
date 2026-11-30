import { Link } from 'react-router-dom';
import { ShieldCheck, PhoneCall, MailCheck, Compass, ArrowRight } from 'lucide-react';
import EmergencyBanner from '../components/EmergencyBanner';
import Navbar from '../components/Navbar';
import About from '../components/About';
import Footer from '../components/Footer';

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1A202C] flex flex-col">
      <EmergencyBanner />
      <Navbar />

      <main className="flex-1">
        <About />

        {/* Support & Official Escalation Section */}
        <section id="contact" className="border-t border-[#E2E4E9] bg-[#FAF9F6] py-16 px-6">
          <div className="mx-auto max-w-5xl grid gap-6 md:grid-cols-3">
            <div className="rounded-lg border border-[#E2E4E9] bg-white p-6 space-y-2.5">
              <div className="inline-flex rounded-md border border-[#EFC5C5] bg-[#FDF2F2] p-2.5 text-[#A62626]">
                <PhoneCall size={20} />
              </div>
              <h2 className="text-base font-semibold text-[#1A202C]">Immediate Fraud Helpline</h2>
              <p className="text-xs leading-relaxed text-[#4A5568]">
                For live financial cyber fraud or unauthorized bank transfers in India, call National Cyber Crime Helpline <strong className="text-[#1A202C]">1930</strong> immediately and file at{' '}
                <a href="https://cybercrime.gov.in/" target="_blank" rel="noopener noreferrer" className="text-[#1F5E4B] font-medium underline">
                  cybercrime.gov.in
                </a>.
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E4E9] bg-white p-6 space-y-2.5">
              <div className="inline-flex rounded-md border border-[#C5DDD5] bg-[#ECF4F1] p-2.5 text-[#1F5E4B]">
                <Compass size={20} />
              </div>
              <h2 className="text-base font-semibold text-[#1A202C]">Verified GPS Transparency</h2>
              <p className="text-xs leading-relaxed text-[#4A5568]">
                Scan Location captures your device coordinates via explicit per-scan GPS permission only. Reported Fraud Location is submitted voluntarily by users inside incident reports.
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E4E9] bg-white p-6 space-y-2.5">
              <div className="inline-flex rounded-md border border-[#C5DDD5] bg-[#ECF4F1] p-2.5 text-[#1F5E4B]">
                <MailCheck size={20} />
              </div>
              <h2 className="text-base font-semibold text-[#1A202C]">Privacy &amp; Compliance</h2>
              <p className="text-xs leading-relaxed text-[#4A5568]">
                All passwords are hashed, sessions are secured with HttpOnly cookies, and raw OTPs/PINs are never stored.
              </p>
              <Link to="/privacy-policy" className="inline-flex items-center gap-1 text-xs font-semibold text-[#1F5E4B] hover:text-[#17493A]">
                Read Privacy Policy <ArrowRight size={13} />
              </Link>
            </div>
          </div>

          <div className="mt-10 text-center">
            <Link
              to="/safety-guide"
              className="inline-flex items-center gap-2 rounded-lg border border-[#CBD0D8] bg-white px-5 py-2.5 text-xs font-semibold text-[#1A202C] hover:bg-[#F3F2EE] transition-colors"
            >
              <ShieldCheck size={15} className="text-[#1F5E4B]" /> Explore Full Cyber Safety Guide
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
