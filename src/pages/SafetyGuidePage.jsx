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
    color: 'text-[#1F5E4B]',
    bg: 'bg-[#ECF4F1]',
    border: 'border-[#E2E4E9]',
    title: 'Contact Your Bank Immediately',
    body: 'Call your bank\'s official 24×7 helpline using the number printed on the back of your card or on the official bank website. Request them to block your account or card if any unauthorized transaction has occurred. Do not use numbers found in a suspicious message.',
  },
  {
    step: 2,
    icon: PhoneCall,
    color: 'text-[#A62626]',
    bg: 'bg-[#FDF2F2]',
    border: 'border-[#EFC5C5]',
    title: 'Call National Cybercrime Helpline 1930',
    body: 'Report financial cyber fraud by calling 1930, the national cybercrime helpline (toll-free). Early reporting increases the chance of freezing fraudulently transferred funds. Note down your complaint number for future reference.',
    highlight: true,
  },
  {
    step: 3,
    icon: ExternalLink,
    color: 'text-[#2B4C7E]',
    bg: 'bg-[#EEF3F9]',
    border: 'border-[#E2E4E9]',
    title: 'File an Online Report at cybercrime.gov.in',
    body: 'Visit the National Cybercrime Reporting Portal and file a formal complaint under the "Report Financial Fraud" section. You will receive a complaint reference number. Keep it safe.',
    link: 'https://cybercrime.gov.in/',
    linkLabel: 'Open cybercrime.gov.in →',
  },
  {
    step: 4,
    icon: FileText,
    color: 'text-[#9A5B13]',
    bg: 'bg-[#FDF6EC]',
    border: 'border-[#E2E4E9]',
    title: 'Preserve All Evidence',
    body: 'Take screenshots of suspicious messages, emails, or websites. Note transaction reference numbers, sender IDs, phone numbers, and dates. Do not delete messages or transaction records, as they are required for investigation.',
  },
  {
    step: 5,
    icon: Lock,
    color: 'text-[#1F6E43]',
    bg: 'bg-[#EEF7F1]',
    border: 'border-[#E2E4E9]',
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
    <div className="min-h-screen bg-[#FAF9F6] text-[#1A202C] flex flex-col">
      <EmergencyBanner />

      {/* Header */}
      <header className="border-b border-[#E2E4E9] bg-white px-6 py-3.5 sticky top-0 z-40">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link
            to="/"
            className="flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B] rounded-lg"
          >
            <div className="rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] p-2 text-[#1F5E4B] transition-colors group-hover:bg-[#DFEBE6]">
              <ShieldCheck size={20} />
            </div>
            <span className="text-lg font-bold tracking-tight text-[#1A202C]">
              Cyber<span className="text-[#1F5E4B]">Shield</span>
            </span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4A5568] hover:text-[#1F5E4B] transition-colors"
          >
            <ArrowLeft size={15} /> Back to Home
          </Link>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="border-b border-[#E2E4E9] bg-[#F3F2EE] py-14 px-6">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-lg border border-[#EFC5C5] bg-[#FDF2F2] text-[#A62626]">
              <ShieldCheck size={28} />
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-[#1A202C] sm:text-4xl">
              Cyber Safety &amp;{' '}
              <span className="text-[#1F5E4B]">
                Emergency Guide
              </span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[#4A5568]">
              If you suspect financial cyber fraud, take these steps immediately. Time is critical — the sooner you report, the higher the chance of recovering funds.
            </p>

            {/* Emergency callout */}
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <a
                href="tel:1930"
                className="inline-flex items-center gap-3 rounded-lg border border-[#EFC5C5] bg-white px-6 py-3.5 text-[#A62626] font-semibold transition-colors hover:bg-[#FDF2F2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B]"
                aria-label="Call cybercrime helpline 1930"
              >
                <PhoneCall size={20} className="text-[#A62626]" />
                <div className="text-left">
                  <p className="text-lg font-bold text-[#1A202C] leading-none">1930</p>
                  <p className="text-xs text-[#A62626] mt-0.5">National Cybercrime Helpline</p>
                </div>
              </a>
              <a
                href="https://cybercrime.gov.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-3 rounded-lg border border-[#C5DDD5] bg-white px-6 py-3.5 font-semibold text-[#1F5E4B] transition-colors hover:bg-[#ECF4F1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B]"
              >
                <ExternalLink size={18} className="text-[#1F5E4B] shrink-0" />
                <div className="text-left">
                  <p className="text-sm font-bold text-[#1A202C] leading-none">cybercrime.gov.in</p>
                  <p className="text-xs text-[#1F5E4B] mt-0.5">File a formal complaint</p>
                </div>
              </a>
            </div>
          </div>
        </section>

        {/* Steps */}
        <section className="py-16 px-6 bg-[#FAF9F6]">
          <div className="mx-auto max-w-4xl">
            <h2 className="text-center text-2xl font-bold tracking-tight text-[#1A202C] mb-10">
              5 Steps to Take After Suspected Cyber Fraud
            </h2>

            <div className="space-y-5">
              {STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className={`relative rounded-lg border ${item.border} bg-white p-6 sm:p-7`}
                  >
                    {item.highlight && (
                      <div className="absolute right-4 top-4 flex items-center gap-1.5 rounded border border-[#EFC5C5] bg-[#FDF2F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#A62626]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#A62626]" />
                        Priority Action
                      </div>
                    )}

                    <div className="flex gap-4">
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border ${item.border} ${item.bg} ${item.color}`}>
                        <Icon size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className={`text-xs font-semibold ${item.color} uppercase tracking-wider`}>
                            Step {item.step}
                          </span>
                        </div>
                        <h3 className="text-lg font-semibold text-[#1A202C] mb-2">{item.title}</h3>
                        <p className="text-sm leading-relaxed text-[#4A5568]">{item.body}</p>

                        {item.link && (
                          <a
                            href={item.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`mt-3 inline-flex items-center gap-1.5 rounded-md ${item.bg} border border-[#CBD0D8] px-3 py-1.5 text-xs font-semibold ${item.color} transition-colors hover:bg-[#E3EBF5]`}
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
        <section className="border-t border-[#E2E4E9] bg-[#F3F2EE] py-14 px-6">
          <div className="mx-auto max-w-4xl">
            <div className="rounded-lg border border-[#EFC5C5] bg-white p-6 sm:p-8">
              <div className="flex items-center gap-3 mb-5">
                <div className="rounded-md border border-[#EFC5C5] bg-[#FDF2F2] p-2 text-[#A62626]">
                  <AlertTriangle size={20} />
                </div>
                <h2 className="text-xl font-bold text-[#1A202C]">What You Must Never Do</h2>
              </div>
              <ul className="space-y-3">
                {DO_NOTS.map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#EFC5C5] bg-[#FDF2F2] text-[#A62626]">
                      <AlertTriangle size={11} />
                    </span>
                    <span className="text-sm leading-relaxed text-[#4A5568]">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Fraud indicators */}
        <section className="border-t border-[#E2E4E9] bg-[#FAF9F6] py-16 px-6">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-2xl font-bold tracking-tight text-[#1A202C] mb-8 text-center">
              Common Fraud Warning Signs Across Digital Channels
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { icon: ExternalLink, color: 'text-[#1F5E4B]', bg: 'bg-[#ECF4F1]', title: 'Lookalike Phishing URLs', desc: 'Links with misspelled brand names, unusual top-level domains (.xyz/.top), raw IP hosts, or shortened redirects.' },
                { icon: MessageSquareText, color: 'text-[#2B4C7E]', bg: 'bg-[#EEF3F9]', title: 'Urgent SMS & WhatsApp Alerts', desc: 'Messages threatening KYC freeze, parcel block, or electricity disconnection within hours to panic you into clicking.' },
                { icon: CreditCard, color: 'text-[#A62626]', bg: 'bg-[#FDF2F2]', title: 'UPI & Fake QR Tricks', desc: 'Requests or altered QR codes asking you to enter your UPI PIN to "receive" cashback, refunds, or prize money.' },
                { icon: ShieldCheck, color: 'text-[#9A5B13]', bg: 'bg-[#FDF6EC]', title: 'Spoofed Sender Emails', desc: 'Official-sounding bank or tax notices originating from free webmail addresses or unverified domains.' },
                { icon: Lock, color: 'text-[#1F6E43]', bg: 'bg-[#EEF7F1]', title: 'OTP, PIN & Remote App Requests', desc: 'Anyone asking for OTPs, banking PINs, or remote screen-sharing apps for "verification" is attempting fraud.' },
                { icon: AlertTriangle, color: 'text-[#9A5B13]', bg: 'bg-[#FDF6EC]', title: 'Manipulated Payment Screenshots', desc: 'Forged transfer receipts showing fake "credited" statuses with mismatched fonts or missing official bank SMS credits.' },
              ].map(({ icon: Icon, color, bg, title, desc }) => (
                <div key={title} className="rounded-lg border border-[#E2E4E9] bg-white p-6">
                  <div className={`mb-4 inline-flex rounded-md border border-[#E2E4E9] p-2.5 ${bg} ${color}`}>
                    <Icon size={18} />
                  </div>
                  <h3 className="mb-2 font-semibold text-[#1A202C]">{title}</h3>
                  <p className="text-sm leading-relaxed text-[#4A5568]">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Official resources */}
        <section className="border-t border-[#E2E4E9] bg-[#F3F2EE] py-14 px-6">
          <div className="mx-auto max-w-4xl">
            <h2 className="mb-8 text-center text-2xl font-bold tracking-tight text-[#1A202C]">
              Official Resources
            </h2>
            <div className="space-y-3">
              {OFFICIAL_RESOURCES.map(({ label, url, desc }) => (
                <a
                  key={label}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-4 rounded-lg border border-[#E2E4E9] bg-white px-6 py-4 transition-colors hover:border-[#CBD0D8] hover:bg-[#FAF9F6] group"
                >
                  <div>
                    <p className="font-semibold text-[#1A202C] group-hover:text-[#1F5E4B] transition-colors">{label}</p>
                    <p className="text-sm text-[#4A5568]">{desc}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:block text-xs text-[#6B7280] font-mono">{url.replace('https://', '')}</span>
                    <ExternalLink size={16} className="text-[#6B7280] group-hover:text-[#1F5E4B] transition-colors" />
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-[#E2E4E9] bg-[#FAF9F6] py-14 px-6">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] text-[#1F5E4B]">
              <CheckCircle2 size={24} />
            </div>
            <h2 className="text-2xl font-bold text-[#1A202C] mb-3">Stay Protected</h2>
            <p className="text-[#4A5568] mb-7 leading-relaxed">
              Use CyberShield&apos;s scanner to evaluate suspicious URLs, messages, emails, and UPI payment requests before taking action.
            </p>
            <Link
              to="/#scanner"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1F5E4B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#17493A]"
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
