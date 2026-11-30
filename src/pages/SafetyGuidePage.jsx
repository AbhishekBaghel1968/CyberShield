import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  PhoneCall,
  ExternalLink,
  AlertTriangle,
  Lock,
  FileText,
  CreditCard,
  MessageSquareText,
  CheckCircle2,
  ArrowLeft,
  Landmark,
} from 'lucide-react';
import EmergencyBanner from '../components/EmergencyBanner';
import Footer from '../components/Footer';

const STEPS = [
  {
    step: 1,
    icon: Landmark,
    color: 'text-cyan-400',
    bg: 'bg-cyan-400/10',
    border: 'border-cyan-400/20',
    title: 'Contact Your Bank Immediately',
    body: 'Call your bank\'s official 24×7 helpline using the number printed on the back of your card or on the official bank website. Request them to block your account or card if any unauthorized transaction has occurred. Do not use numbers found in a suspicious message.',
  },
  {
    step: 2,
    icon: PhoneCall,
    color: 'text-rose-400',
    bg: 'bg-rose-400/10',
    border: 'border-rose-400/20',
    title: 'Call National Cybercrime Helpline 1930',
    body: 'Report financial cyber fraud by calling 1930, the national cybercrime helpline (toll-free). Early reporting increases the chance of freezing fraudulently transferred funds. Note down your complaint number for future reference.',
    highlight: true,
  },
  {
    step: 3,
    icon: ExternalLink,
    color: 'text-violet-400',
    bg: 'bg-violet-400/10',
    border: 'border-violet-400/20',
    title: 'File an Online Report at cybercrime.gov.in',
    body: 'Visit the National Cybercrime Reporting Portal and file a formal complaint under the "Report Financial Fraud" section. You will receive a complaint reference number. Keep it safe.',
    link: 'https://cybercrime.gov.in/',
    linkLabel: 'Open cybercrime.gov.in →',
  },
  {
    step: 4,
    icon: FileText,
    color: 'text-amber-400',
    bg: 'bg-amber-400/10',
    border: 'border-amber-400/20',
    title: 'Preserve All Evidence',
    body: 'Take screenshots of suspicious messages, emails, or websites. Note transaction reference numbers, sender IDs, phone numbers, and dates. Do not delete messages or transaction records, as they are required for investigation.',
  },
  {
    step: 5,
    icon: Lock,
    color: 'text-emerald-400',
    bg: 'bg-emerald-400/10',
    border: 'border-emerald-400/20',
    title: 'Never Share Credentials After an Incident',
    body: 'Fraudsters often call back impersonating police, bank officers, or cybercrime officials. Never share your OTP, PIN, card number, bank password, or Aadhaar details over the phone or via any website — even after reporting an incident.',
  },
];

const DO_NOTS = [
  'Share your UPI PIN, ATM PIN, internet banking password, or OTP with anyone, including people who claim to be bank representatives.',
  'Click links in unsolicited SMS, WhatsApp, or email messages that ask you to verify your account or claim a prize.',
  'Call phone numbers mentioned in suspicious messages. Always use numbers from the official bank website or your bank card.',
  'Download apps or grant remote access to your device in response to a fraud complaint call.',
  'Delay reporting — every hour matters when fraudulent funds are being transferred.',
];

const OFFICIAL_RESOURCES = [
  { label: 'National Cybercrime Reporting Portal', url: 'https://cybercrime.gov.in/', desc: 'File a formal cybercrime complaint' },
  { label: 'RBI Sachet Portal', url: 'https://sachet.rbi.org.in/', desc: 'Report unauthorized financial entities' },
  { label: 'CERT-In', url: 'https://www.cert-in.org.in/', desc: 'Indian Computer Emergency Response Team' },
];

export default function SafetyGuidePage() {
  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100 flex flex-col">
      <EmergencyBanner />

      {/* Header */}
      <header className="border-b border-white/10 bg-[#080d18]/90 px-6 py-4 backdrop-blur-md sticky top-0 z-40">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link
            to="/"
            className="flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-lg"
          >
            <div className="rounded-xl bg-cyan-400/10 p-2 text-cyan-400 transition-colors group-hover:bg-cyan-400/20">
              <ShieldCheck size={22} />
            </div>
            <span className="text-lg font-bold tracking-wide text-white">
              Cyber<span className="text-cyan-400">Shield</span>
            </span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-cyan-400 transition"
          >
            <ArrowLeft size={15} /> Back to Home
          </Link>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-white/10 bg-gradient-to-b from-[#0a1020] to-[#080d18] py-16 px-6">
          <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-64 -translate-x-1/2 rounded-full bg-cyan-500/8 blur-3xl" />
          <div className="mx-auto max-w-3xl text-center relative">
            <div className="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-400/10 text-rose-400">
              <ShieldCheck size={32} />
            </div>
            <h1 className="text-3xl font-extrabold text-white sm:text-4xl">
              Cyber Safety &amp;{' '}
              <span className="bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
                Emergency Guide
              </span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              If you suspect financial cyber fraud, take these steps immediately. Time is critical — the sooner you report, the higher the chance of recovering funds.
            </p>

            {/* Emergency callout */}
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <a
                href="tel:1930"
                className="inline-flex items-center gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-6 py-3.5 text-rose-300 font-semibold transition hover:bg-rose-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                aria-label="Call cybercrime helpline 1930"
              >
                <PhoneCall size={20} className="text-rose-400" />
                <div className="text-left">
                  <p className="text-lg font-extrabold text-white leading-none">1930</p>
                  <p className="text-xs text-rose-300 mt-0.5">National Cybercrime Helpline</p>
                </div>
              </a>
              <a
                href="https://cybercrime.gov.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 rounded-2xl border border-cyan-500/40 bg-cyan-500/10 px-6 py-3.5 font-semibold text-cyan-300 transition hover:bg-cyan-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <ExternalLink size={18} className="text-cyan-400 shrink-0" />
                <div className="text-left">
                  <p className="text-sm font-bold text-white leading-none">cybercrime.gov.in</p>
                  <p className="text-xs text-cyan-300 mt-0.5">File a formal complaint</p>
                </div>
              </a>
            </div>
          </div>
        </section>

        {/* Steps */}
        <section className="py-16 px-6">
          <div className="mx-auto max-w-4xl">
            <h2 className="text-center text-2xl font-extrabold text-white mb-12">
              5 Steps to Take After Suspected Cyber Fraud
            </h2>

            <div className="space-y-6">
              {STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className={`relative rounded-2xl border ${item.border} bg-[#0f172a] p-6 sm:p-7 ${
                      item.highlight ? 'ring-1 ring-rose-500/30' : ''
                    }`}
                  >
                    {item.highlight && (
                      <div className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-300 border border-rose-500/30">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
                        Priority Action
                      </div>
                    )}

                    <div className="flex gap-4">
                      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${item.bg} ${item.color}`}>
                        <Icon size={22} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`text-xs font-bold ${item.color} uppercase tracking-widest`}>
                            Step {item.step}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-white mb-2">{item.title}</h3>
                        <p className="text-sm leading-relaxed text-slate-300">{item.body}</p>

                        {item.link && (
                          <a
                            href={item.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`mt-3 inline-flex items-center gap-1.5 rounded-lg ${item.bg} border ${item.border} px-3 py-1.5 text-xs font-semibold ${item.color} transition hover:brightness-125`}
                          >
                            {item.linkLabel} <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Do NOT section */}
        <section className="border-t border-white/10 bg-[#090f1d] py-16 px-6">
          <div className="mx-auto max-w-4xl">
            <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6 sm:p-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="rounded-xl bg-rose-500/20 p-2.5 text-rose-400">
                  <AlertTriangle size={22} />
                </div>
                <h2 className="text-xl font-bold text-white">What You Must Never Do</h2>
              </div>
              <ul className="space-y-3">
                {DO_NOTS.map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-500/20 text-rose-400">
                      <AlertTriangle size={11} />
                    </span>
                    <span className="text-sm leading-relaxed text-slate-300">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Fraud indicators */}
        <section className="border-t border-white/10 py-16 px-6">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-2xl font-extrabold text-white mb-8 text-center">
              Common Fraud Warning Signs Across Digital Channels
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { icon: ExternalLink, color: 'text-cyan-400', bg: 'bg-cyan-400/10', title: 'Lookalike Phishing URLs', desc: 'Links with misspelled brand names, unusual top-level domains (.xyz/.top), raw IP hosts, or shortened redirects.' },
                { icon: MessageSquareText, color: 'text-violet-400', bg: 'bg-violet-400/10', title: 'Urgent SMS & WhatsApp Alerts', desc: 'Messages threatening KYC freeze, parcel block, or electricity disconnection within hours to panic you into clicking.' },
                { icon: CreditCard, color: 'text-rose-400', bg: 'bg-rose-400/10', title: 'UPI & Fake QR Tricks', desc: 'Requests or altered QR codes asking you to enter your UPI PIN to "receive" cashback, refunds, or prize money.' },
                { icon: ShieldCheck, color: 'text-amber-400', bg: 'bg-amber-400/10', title: 'Spoofed Sender Emails', desc: 'Official-sounding bank or tax notices originating from free webmail addresses or unverified domains.' },
                { icon: Lock, color: 'text-emerald-400', bg: 'bg-emerald-400/10', title: 'OTP, PIN & Remote App Requests', desc: 'Anyone asking for OTPs, banking PINs, or remote screen-sharing apps for "verification" is attempting fraud.' },
                { icon: AlertTriangle, color: 'text-orange-400', bg: 'bg-orange-400/10', title: 'Manipulated Payment Screenshots', desc: 'Forged transfer receipts showing fake "credited" statuses with mismatched fonts or missing official bank SMS credits.' },
              ].map(({ icon: Icon, color, bg, title, desc }) => (
                <div key={title} className="rounded-2xl border border-white/10 bg-[#0f172a] p-6">
                  <div className={`mb-4 inline-flex rounded-xl p-3 ${bg} ${color}`}>
                    <Icon size={20} />
                  </div>
                  <h3 className="mb-2 font-bold text-white">{title}</h3>
                  <p className="text-sm leading-relaxed text-slate-300">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Official resources */}
        <section className="border-t border-white/10 bg-[#090f1d] py-16 px-6">
          <div className="mx-auto max-w-4xl">
            <h2 className="mb-8 text-center text-2xl font-extrabold text-white">
              Official Resources
            </h2>
            <div className="space-y-3">
              {OFFICIAL_RESOURCES.map(({ label, url, desc }) => (
                <a
                  key={label}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0f172a] px-6 py-4 transition hover:border-cyan-400/30 hover:bg-[#101e35] group"
                >
                  <div>
                    <p className="font-semibold text-white group-hover:text-cyan-300 transition">{label}</p>
                    <p className="text-sm text-slate-400">{desc}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:block text-xs text-slate-500 font-mono">{url.replace('https://', '')}</span>
                    <ExternalLink size={16} className="text-slate-500 group-hover:text-cyan-400 transition" />
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-white/10 py-16 px-6">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-400/10 text-cyan-400">
              <CheckCircle2 size={28} />
            </div>
            <h2 className="text-2xl font-extrabold text-white mb-4">Stay Protected</h2>
            <p className="text-slate-300 mb-8 leading-relaxed">
              Use CyberShield&apos;s scanner to evaluate suspicious URLs, messages, emails, and UPI payment requests before taking action.
            </p>
            <Link
              to="/#scanner"
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-6 py-3.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-400/20 transition hover:bg-cyan-300"
            >
              <ShieldCheck size={17} /> Open Scanner
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
