import { useState } from 'react';
import {
  Mail,
  ShieldCheck,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  FileText,
  Sparkles,
} from 'lucide-react';

const SAMPLE_EMAIL = {
  sender: 'security-alert@update-bank-access.com',
  subject: 'Urgent Action Required: Account Suspension in 24 Hours',
  emailText:
    'Dear Customer, we identified multiple unverified login attempts on your digital profile. To prevent permanent suspension of your banking access, immediately click the link below to confirm your phone number and security OTP. http://fake-login-portal.net/verify',
};

export default function EmailAnalysisForm() {
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [emailText, setEmailText] = useState('');
  const [errors, setErrors] = useState({});
  const [submittedData, setSubmittedData] = useState(null);

  // Validate fields
  function validate() {
    const errs = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!sender.trim()) {
      errs.sender = 'Sender email address is required.';
    } else if (!emailRegex.test(sender.trim())) {
      errs.sender = 'Please enter a valid email format (e.g., name@domain.com).';
    }

    if (!subject.trim()) {
      errs.subject = 'Email subject is required.';
    } else if (subject.trim().length < 3) {
      errs.subject = 'Subject must be at least 3 characters long.';
    }

    if (!emailText.trim()) {
      errs.emailText = 'Email message body is required.';
    } else if (emailText.trim().length < 10) {
      errs.emailText = 'Message body must be at least 10 characters long.';
    }

    return errs;
  }

  function handleSubmit(event) {
    event.preventDefault();
    setSubmittedData(null);

    const validationErrors = validate();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    // Input is valid. Display Phase 1 confirmation without any fake detection claims.
    setSubmittedData({
      sender: sender.trim(),
      subject: subject.trim(),
      charCount: emailText.trim().length,
      timestamp: new Date().toLocaleTimeString(),
    });
  }

  function handleReset() {
    setSender('');
    setSubject('');
    setEmailText('');
    setErrors({});
    setSubmittedData(null);
  }

  function handleLoadSample() {
    setSender(SAMPLE_EMAIL.sender);
    setSubject(SAMPLE_EMAIL.subject);
    setEmailText(SAMPLE_EMAIL.emailText);
    setErrors({});
    setSubmittedData(null);
  }

  return (
    <section
      id="email-analysis"
      className="border-t border-white/10 bg-[#070d18] px-6 py-20"
    >
      <div className="mx-auto max-w-3xl">
        {/* Section Header */}
        <div className="mb-10 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-400/10 text-cyan-400">
            <Mail size={28} />
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3.5 py-1 text-xs font-medium text-cyan-400 mb-3">
            <ShieldCheck size={13} />
            Email Validation Check
          </div>

          <h2 className="text-3xl font-extrabold text-white sm:text-4xl">
            Analyze Suspicious Email
          </h2>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300">
            Validate email format fields client-side. Sign in to run full heuristic risk analysis via the CyberShield Scanner.
          </p>
        </div>

        {/* Form Container */}
        <div className="rounded-3xl border border-white/10 bg-[#0f172a] p-6 shadow-2xl sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-white">
                Input Validation Demonstrator
              </h3>
              <p className="text-xs text-slate-400">
                All validation is evaluated immediately in the browser.
              </p>
            </div>

            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:bg-cyan-400/20"
            >
              <Sparkles size={13} />
              Load Sample Phishing Text
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
            {/* Sender Input */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="sender"
                  className="text-sm font-medium text-slate-200"
                >
                  Sender Email Address <span className="text-cyan-400">*</span>
                </label>
                {sender && !errors.sender && (
                  <span className="text-xs text-emerald-400 inline-flex items-center gap-1">
                    <CheckCircle2 size={12} /> Format valid
                  </span>
                )}
              </div>

              <input
                id="sender"
                type="email"
                value={sender}
                onChange={(e) => {
                  setSender(e.target.value);
                  if (errors.sender) setErrors((prev) => ({ ...prev, sender: null }));
                }}
                placeholder="e.g., support@secure-banking-alert.com"
                className={`w-full rounded-xl border bg-[#080d18] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 ${
                  errors.sender
                    ? 'border-rose-500/80 focus:border-rose-500 focus:ring-rose-500'
                    : 'border-slate-800 focus:border-cyan-400 focus:ring-cyan-400'
                }`}
              />
              {errors.sender && (
                <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-400">
                  <AlertCircle size={13} />
                  {errors.sender}
                </p>
              )}
            </div>

            {/* Subject Input */}
            <div>
              <label
                htmlFor="subject"
                className="mb-2 block text-sm font-medium text-slate-200"
              >
                Email Subject Line <span className="text-cyan-400">*</span>
              </label>

              <input
                id="subject"
                type="text"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  if (errors.subject) setErrors((prev) => ({ ...prev, subject: null }));
                }}
                placeholder="e.g., Action Required: Verify your online banking credentials"
                className={`w-full rounded-xl border bg-[#080d18] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 ${
                  errors.subject
                    ? 'border-rose-500/80 focus:border-rose-500 focus:ring-rose-500'
                    : 'border-slate-800 focus:border-cyan-400 focus:ring-cyan-400'
                }`}
              />
              {errors.subject && (
                <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-400">
                  <AlertCircle size={13} />
                  {errors.subject}
                </p>
              )}
            </div>

            {/* Body Textarea */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="emailText"
                  className="text-sm font-medium text-slate-200"
                >
                  Email Content / Message Body <span className="text-cyan-400">*</span>
                </label>
                <span className="text-xs text-slate-400">
                  {emailText.length} characters
                </span>
              </div>

              <textarea
                id="emailText"
                rows={5}
                value={emailText}
                onChange={(e) => {
                  setEmailText(e.target.value);
                  if (errors.emailText) setErrors((prev) => ({ ...prev, emailText: null }));
                }}
                placeholder="Paste sample email text or click 'Load Sample Phishing Text' above..."
                className={`w-full resize-y rounded-xl border bg-[#080d18] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 ${
                  errors.emailText
                    ? 'border-rose-500/80 focus:border-rose-500 focus:ring-rose-500'
                    : 'border-slate-800 focus:border-cyan-400 focus:ring-cyan-400'
                }`}
              />
              {errors.emailText && (
                <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-400">
                  <AlertCircle size={13} />
                  {errors.emailText}
                </p>
              )}
              <p className="mt-2 text-xs text-slate-400">
                Security notice: Never paste real passwords, PIN numbers, or sensitive personal data.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-3 sm:flex-row pt-2">
              <button
                type="submit"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-6 py-3.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 shadow-lg shadow-cyan-400/20"
              >
                <ShieldCheck size={18} />
                Validate & Submit Demo
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-5 py-3.5 text-sm font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
              >
                <RotateCcw size={16} />
                Reset Fields
              </button>
            </div>
          </form>

          {/* Submission Feedback (100% Honest - No Fake Scoring) */}
          {submittedData && (
            <div
              role="status"
              className="mt-6 rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-5 sm:p-6 animate-in fade-in duration-200"
            >
              <div className="flex items-start gap-3.5">
                <div className="rounded-xl bg-cyan-400/10 p-2 text-cyan-400 shrink-0">
                  <CheckCircle2 size={24} />
                </div>

                <div className="w-full">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-base font-semibold text-cyan-300">
                      Client-Side Validation Passed
                    </h4>
                    <span className="text-xs font-mono text-slate-400">
                      Validated at {submittedData.timestamp}
                    </span>
                  </div>

                  <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-300">
                    All inputs met syntax criteria. Use the authenticated CyberShield Scanner for full heuristic evaluation.
                  </p>

                  {/* Summary of validated input */}
                  <div className="mt-4 rounded-xl border border-slate-800 bg-[#080d18] p-3.5 text-xs space-y-1.5 text-slate-300">
                    <div className="flex items-center gap-2">
                      <FileText size={14} className="text-cyan-400 shrink-0" />
                      <span className="text-slate-400">Sender:</span>
                      <span className="font-mono text-white truncate">{submittedData.sender}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 pl-5">Subject:</span>
                      <span className="text-white truncate">{submittedData.subject}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 pl-5">Payload:</span>
                      <span className="text-white">{submittedData.charCount} characters processed</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
