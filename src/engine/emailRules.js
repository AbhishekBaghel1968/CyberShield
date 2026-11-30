/**
 * CyberShield Phase 2 — Email Analysis Rules
 *
 * Analyses sender address format, subject line, and message body.
 * Does NOT inspect email headers, SPF, DKIM, DMARC, or sender authenticity —
 * only the text data explicitly provided by the user is checked.
 * A match is a warning indicator, not proof of fraud.
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Free/generic email providers that are unusual for official communications. */
const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com',
  'protonmail.com', 'icloud.com', 'aol.com', 'rediffmail.com', 'ymail.com',
  'mail.com', 'zoho.com', 'inbox.com', 'gmx.com', 'yandex.com',
]);

/**
 * If the sender claims to be from one of these authority categories
 * via their display name or sender string, but their actual domain
 * is a free provider, it is suspicious.
 */
const AUTHORITY_CLAIMS = [
  'bank', 'sbi', 'hdfc', 'icici', 'axis', 'kotak', 'rbi', 'npci',
  'amazon', 'paypal', 'netflix', 'google', 'microsoft', 'apple',
  'support', 'security', 'noreply', 'alert', 'team', 'service',
  'admin', 'helpdesk', 'verification', 'government', 'income-tax',
];

/** Patterns that indicate a deceptive sender domain. */
const SUSPICIOUS_SENDER_PATTERNS = [
  /\d{3,}/,                             // 3+ consecutive digits in domain
  /-(secure|login|verify|update|bank|alert|account|access)-/i, // hyphen-keyword-hyphen
  /\.(xyz|top|tk|pw|cc|club|online|site|icu|gq|ml|cf|ga|buzz)$/i, // abused TLDs
  /secure.*bank/i,
  /bank.*secure/i,
  /paypal.*\.(net|org|info|biz)/i,
  /support.*@.*(?!paypal\.com|google\.com|microsoft\.com)/i,
];

const URGENCY_SUBJECT_PHRASES = [
  'urgent', 'action required', 'act now', 'immediately', 'final notice',
  'last warning', 'account suspended', 'verify now', 'confirm now',
  'respond immediately', 'time sensitive', 'important notice', 'account alert',
  'security alert', 'unusual activity', 'suspicious login', 'unauthorized access',
];

const SUSPENSION_BODY_PHRASES = [
  'account will be suspended', 'account suspended', 'access will be restricted',
  'account will be terminated', 'account will be closed', 'account blocked',
  'account has been flagged', 'will lose access', 'permanent suspension',
  'deactivated', 'blocked your account',
];

const CREDENTIAL_REQUEST_PHRASES = [
  'verify your otp', 'enter your otp', 'share your otp', 'provide your otp',
  'enter your password', 'confirm your password', 'reset your password',
  'click here to verify', 'verify your identity', 'confirm your details',
  'enter your card', 'card number', 'cvv', 'billing details', 'banking credentials',
  'social security', 'aadhaar number', 'pan number',
  'net banking password', 'internet banking',
];

const SUSPICIOUS_BODY_LINK_PATTERNS = [
  /https?:\/\/[^\s]+/i,
  /click here/i,
  /tap here/i,
  /click the link/i,
  /follow the link/i,
  /visit the link/i,
  /open the link/i,
  /verify here/i,
  /login here/i,
  /confirm here/i,
];

const PRIZE_BODY_PHRASES = [
  'you have won', 'you\'ve won', 'congratulations', 'lottery', 'lucky draw',
  'prize money', 'cash prize', 'claim your reward', 'claim your prize',
  'jackpot', 'lucky winner', 'won ₹', 'won rs.', 'won inr',
];

const PAYMENT_PRESSURE_PHRASES = [
  'pay now', 'payment required', 'overdue payment', 'outstanding balance',
  'pay immediately', 'send payment', 'transfer money', 'wire transfer',
  'gift card', 'itunes card', 'google play card',
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function matchesAny(lower, phrases) {
  return phrases.some((p) => lower.includes(p.toLowerCase()));
}

function matchesAnyRegex(text, patterns) {
  return patterns.some((p) => p.test(text));
}

/** Extract domain from email address string, or null if invalid. */
function extractDomain(email) {
  const at = email.lastIndexOf('@');
  if (at < 0) return null;
  return email.slice(at + 1).toLowerCase().trim();
}

// ---------------------------------------------------------------------------
// Rule functions — each receives ({ sender, subject, body })
// ---------------------------------------------------------------------------

function ruleFreeEmailWithAuthorityClaim({ sender, subject, body }) {
  const domain = extractDomain(sender);
  if (!domain) return null;
  if (!FREE_EMAIL_DOMAINS.has(domain)) return null;

  const combined = `${sender} ${subject} ${body}`.toLowerCase();
  const claim = AUTHORITY_CLAIMS.find((c) => combined.includes(c));
  if (claim) {
    return {
      id: 'email-free-domain-authority',
      label: `Authority claim from a free email provider (@${domain})`,
      explanation: `The sender uses a free email service (@${domain}) but the content suggests it claims to represent an official organisation (related to "${claim}"). Legitimate banks, payment services, and government bodies use their own official domains, not free providers.`,
      weight: 20,
    };
  }
  return null;
}

function ruleSuspiciousSenderDomain({ sender }) {
  const domain = extractDomain(sender);
  if (!domain) return null;
  if (FREE_EMAIL_DOMAINS.has(domain)) return null; // handled by other rule

  const matched = SUSPICIOUS_SENDER_PATTERNS.find((p) => p.test(domain));
  if (matched) {
    return {
      id: 'email-suspicious-sender-domain',
      label: `Suspicious sender domain pattern (@${domain})`,
      explanation: `The sender domain "@${domain}" matches patterns commonly found in phishing email addresses, such as hyphens around keywords (e.g., -secure-), numeric strings, or abused TLDs. Verify the sender's domain against the official website.`,
      weight: 20,
    };
  }
  return null;
}

function ruleUrgentSubject({ subject }) {
  const lower = subject.toLowerCase();
  const found = URGENCY_SUBJECT_PHRASES.filter((p) => lower.includes(p.toLowerCase()));
  if (found.length > 0) {
    return {
      id: 'email-urgent-subject',
      label: `Urgency or alarm language in subject line ("${found[0]}")`,
      explanation: `The subject line contains urgency-inducing or alarming language ("${found[0]}"). Phishing emails frequently use alarming subjects to bypass critical thinking and prompt hasty action.`,
      weight: 15,
    };
  }
  return null;
}

function ruleSuspensionBody({ body }) {
  const lower = body.toLowerCase();
  if (matchesAny(lower, SUSPENSION_BODY_PHRASES)) {
    return {
      id: 'email-suspension-body',
      label: 'Account suspension or access restriction threat in body',
      explanation:
        'The email body threatens account suspension or access restriction. This is a classic phishing pressure tactic. Legitimate organisations provide written notice and official channels — they do not threaten via unsolicited email.',
      weight: 20,
    };
  }
  return null;
}

function ruleCredentialRequestBody({ body }) {
  const lower = body.toLowerCase();
  const found = CREDENTIAL_REQUEST_PHRASES.filter((p) => lower.includes(p.toLowerCase()));
  if (found.length > 0) {
    return {
      id: 'email-credential-request',
      label: 'Credential, OTP, or personal data request in body',
      explanation: `The email body appears to request sensitive information ("${found[0]}"). No legitimate service will ask for your OTP, password, card number, CVV, or government ID via email. Do not provide this information.`,
      weight: 25,
    };
  }
  return null;
}

function ruleSuspiciousBodyLink({ body }) {
  if (matchesAnyRegex(body, SUSPICIOUS_BODY_LINK_PATTERNS)) {
    return {
      id: 'email-body-link',
      label: 'Suspicious link or click prompt in body',
      explanation:
        `The email body contains a URL or a prompt to click a link. Phishing emails use links to redirect victims to fake login pages. Always verify a URL's domain independently before clicking.`,
      weight: 20,
    };
  }
  return null;
}

function rulePrizeBody({ subject, body }) {
  const combined = `${subject} ${body}`.toLowerCase();
  if (matchesAny(combined, PRIZE_BODY_PHRASES)) {
    return {
      id: 'email-prize',
      label: 'Prize, lottery, or reward claim',
      explanation:
        'The email claims you have won a prize, lottery, or unexpected reward. These are overwhelmingly associated with scams designed to collect personal information or advance fees.',
      weight: 15,
    };
  }
  return null;
}

function rulePaymentPressure({ subject, body }) {
  const combined = `${subject} ${body}`.toLowerCase();
  if (matchesAny(combined, PAYMENT_PRESSURE_PHRASES)) {
    return {
      id: 'email-payment-pressure',
      label: 'Urgent payment or financial transfer request',
      explanation:
        'The email pressures you to make a payment, transfer money, or purchase gift cards. This pattern is common in business email compromise (BEC) scams and advance-fee fraud.',
      weight: 15,
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Exported rule list
// ---------------------------------------------------------------------------

export const EMAIL_RULES = [
  ruleFreeEmailWithAuthorityClaim,
  ruleSuspiciousSenderDomain,
  ruleUrgentSubject,
  ruleSuspensionBody,
  ruleCredentialRequestBody,
  ruleSuspiciousBodyLink,
  rulePrizeBody,
  rulePaymentPressure,
];
