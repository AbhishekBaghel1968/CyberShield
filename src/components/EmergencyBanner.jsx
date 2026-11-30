import { PhoneCall, ExternalLink, X } from 'lucide-react';
import { useState } from 'react';

export default function EmergencyBanner() {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div
      role="banner"
      aria-label="Cybercrime emergency notice"
      className="relative z-50 bg-gradient-to-r from-rose-950/90 via-rose-900/80 to-rose-950/90 border-b border-rose-500/40 px-4 py-2.5 text-center backdrop-blur-sm"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1 pr-8 text-xs sm:text-sm">
        {/* Pulse Dot */}
        <span className="inline-flex items-center gap-1.5 font-semibold text-rose-300">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-400" />
          </span>
          Cyber Fraud Alert
        </span>

        <span className="text-slate-300">
          Financial cyber fraud?{' '}
          <a
            href="tel:1930"
            className="font-bold text-white underline underline-offset-2 transition hover:text-rose-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 rounded"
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
            className="inline-flex items-center gap-1 font-bold text-white underline underline-offset-2 transition hover:text-rose-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 rounded"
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
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-rose-300 transition hover:bg-rose-500/20 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
      >
        <X size={15} />
      </button>
    </div>
  );
}
