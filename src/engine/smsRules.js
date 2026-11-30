/**
 * CyberShield Phase 2 — SMS / WhatsApp Analysis Rules
 *
 * All checks are purely text-based heuristics on the supplied message string.
 * A match is a warning indicator, not proof of fraud.
 */

// ---------------------------------------------------------------------------
// Keyword lists
// ---------------------------------------------------------------------------

const URGENCY_PHRASES = [
  'urgent', 'immediately', 'act now', 'right now', 'asap', 'within 24 hours',
  'within 24hrs', 'in the next', 'expires today', 'last chance', 'final notice',
  'do not delay', 'time sensitive', 'limited time', 'hurry',
];

const SUSPENSION_PHRASES = [
  'account suspended', 'account has been suspended', 'account blocked',
  'account will be blocked', 'account will be closed', 'account will be deactivated',
  'service suspended', 'access suspended', 'will be terminated', 'deactivated',
  'blocked permanently', 'permanently block',
];

const CREDENTIAL_REQUEST_PHRASES = [
  'share your otp', 'enter your otp', 'your otp is', 'otp to', 'otp immediately',
  'send otp', 'provide otp', 'otp on', 'enter pin', 'your pin', 'share pin',
  'banking password', 'net banking password', 'share password', 'your password',
  'credit card number', 'card number', 'cvv', 'card details', 'banking details',
  'share your details', 'confirm your details', 'verify your details',
  'enter your credentials', 'login credentials',
];

const SUSPICIOUS_LINK_PATTERNS = [
  /https?:\/\/[^\s]+/i,           // Any http/https link
  /bit\.ly\//i,
  /tinyurl\.com\//i,
  /goo\.gl\//i,
  /t\.co\//i,
  /short\.link\//i,
  /rb\.gy\//i,
  /click here/i,
  /tap here/i,
  /visit the link/i,
  /follow this link/i,
  /open the link/i,
];

const PRIZE_PHRASES = [
  'congratulations', 'you have won', 'you\'ve won', 'you are selected',
  'you are the winner', 'lucky winner', 'prize money', 'cash prize',
  'claim your prize', 'lottery', 'lucky draw', 'scratch card',
  'free gift', 'reward of', 'cash reward', 'won ₹', 'won rs.',
  'won inr', 'jackpot',
];

const IMPERSONATION_PHRASES = [
  'sbi bank', 'hdfc bank', 'icici bank', 'axis bank', 'kotak bank',
  'paytm team', 'google pay team', 'phonepe team', 'npci team', 'rbi team',
  'income tax department', 'it department', 'government of india',
  'prime minister', 'trai', 'telecom regulatory',
  'cybercrime department', 'police department', 'cbi',
  'amazon customer', 'flipkart team', 'amazon team',
  'your bank', 'from the bank',
];

const IMMEDIATE_PAYMENT_PHRASES = [
  'pay immediately', 'pay now', 'transfer now', 'transfer immediately',
  'send money now', 'instant transfer', 'pay to avoid', 'payment required immediately',
  'pay ₹', 'send ₹', 'transfer ₹', 'pay rs.', 'send rs.',
  'pay inr', 'clear your dues', 'pay your dues',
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

// ---------------------------------------------------------------------------
// Rule functions
// ---------------------------------------------------------------------------

function ruleUrgency(text) {
  const lower = text.toLowerCase();
  const found = URGENCY_PHRASES.filter((p) => lower.includes(p.toLowerCase()));
  if (found.length > 0) {
    return {
      id: 'sms-urgency',
      label: 'Urgency language detected',
      explanation: `The message uses urgency-inducing language ("${found[0]}"${found.length > 1 ? ` and ${found.length - 1} more` : ''}). Creating a false sense of urgency is a common social-engineering tactic to prevent victims from thinking critically.`,
      weight: 15,
    };
  }
  return null;
}

function ruleSuspension(text) {
  const lower = text.toLowerCase();
  if (matchesAny(lower, SUSPENSION_PHRASES)) {
    return {
      id: 'sms-suspension',
      label: 'Account suspension or blocking threat',
      explanation:
        'The message threatens account suspension or permanent blocking. Scammers use this tactic to coerce victims into acting without verification. Legitimate organisations send official notices and do not demand immediate action via SMS.',
      weight: 20,
    };
  }
  return null;
}

function ruleCredentialRequest(text) {
  const lower = text.toLowerCase();
  const found = CREDENTIAL_REQUEST_PHRASES.filter((p) => lower.includes(p.toLowerCase()));
  if (found.length > 0) {
    return {
      id: 'sms-credential-request',
      label: 'OTP, PIN, or credential solicitation',
      explanation: `The message appears to request sensitive credentials (e.g., "${found[0]}"). No legitimate bank, payment service, or government body will ask for your OTP, PIN, or banking password via SMS.`,
      weight: 25,
    };
  }
  return null;
}

function ruleSuspiciousLink(text) {
  if (matchesAnyRegex(text, SUSPICIOUS_LINK_PATTERNS)) {
    return {
      id: 'sms-link',
      label: 'Suspicious or unsolicited link present',
      explanation:
        'The message contains a URL or a prompt to click a link. Unsolicited links in SMS or WhatsApp messages are a primary delivery mechanism for phishing pages. Do not click links in unexpected messages.',
      weight: 20,
    };
  }
  return null;
}

function rulePrize(text) {
  const lower = text.toLowerCase();
  if (matchesAny(lower, PRIZE_PHRASES)) {
    return {
      id: 'sms-prize',
      label: 'Lottery, prize, or unrealistic reward claim',
      explanation:
        'The message claims you have won a prize, lottery, or unexpected cash reward. These are almost universally advance-fee or credential-harvesting scams. Legitimate lotteries do not notify winners via SMS.',
      weight: 20,
    };
  }
  return null;
}

function ruleImpersonation(text) {
  const lower = text.toLowerCase();
  const found = IMPERSONATION_PHRASES.filter((p) => lower.includes(p.toLowerCase()));
  if (found.length > 0) {
    return {
      id: 'sms-impersonation',
      label: `Possible impersonation of a known organisation ("${found[0]}")`,
      explanation: `The message mentions "${found[0]}", suggesting it may impersonate a bank, government body, or well-known service. Always verify sensitive communications by calling the organisation's official helpline.`,
      weight: 15,
    };
  }
  return null;
}

function ruleImmediatePayment(text) {
  const lower = text.toLowerCase();
  if (matchesAny(lower, IMMEDIATE_PAYMENT_PHRASES)) {
    return {
      id: 'sms-immediate-payment',
      label: 'Immediate payment or money transfer demand',
      explanation:
        'The message demands an urgent payment or money transfer. Legitimate payment requests go through official apps or portals with proper authentication, not via plain SMS.',
      weight: 20,
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Exported rule list
// ---------------------------------------------------------------------------

export const SMS_RULES = [
  ruleUrgency,
  ruleSuspension,
  ruleCredentialRequest,
  ruleSuspiciousLink,
  rulePrize,
  ruleImpersonation,
  ruleImmediatePayment,
];
