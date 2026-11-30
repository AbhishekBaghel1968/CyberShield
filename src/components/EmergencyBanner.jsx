import { PhoneCall, ExternalLink, X } from 'lucide-react';
import { useState } from 'react';

export default function EmergencyBanner() {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div
      role="banner"
      aria-label="Cybercrime emergency notice"
      className="relative z-50 bg-[#FDF2F2] border-b border-[#EFC5C5] px-4 py-2 text-center"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1 pr-8 text-xs sm:text-sm">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#A62626]">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#A62626]" />
          Cyber Fraud Alert
        </span>

        <span className="text-[#4A5568]">
          Financial cyber fraud?{' '}
          <a
            href="tel:1930"
            className="font-semibold text-[#1A202C] underline underline-offset-2 transition hover:text-[#A62626] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B] rounded"
            aria-label="Call cybercrime helpline 1930"
          >
            <PhoneCall size={13} className="inline mr-1 -mt-0.5" />
            Call 1930 promptly
          </a>{' '}
          and report at{' '}
          <a
            href="https://cybercrime.gov.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#1A202C] underline underline-offset-2 transition hover:text-[#A62626] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B] rounded"
            aria-label="Report at cybercrime.gov.in (opens in new tab)"
          >
            cybercrime.gov.in
            <ExternalLink size={11} />
          </a>
        </span>
      </div>

      {/* Dismiss Button */}
      <button
        type="button"
        aria-label="Dismiss emergency banner"
        onClick={() => setDismissed(true)}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#A62626] transition hover:bg-[#F8DCDC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B]"
      >
        <X size={15} />
      </button>
    </div>
  );
}
