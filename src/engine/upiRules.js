/**
 * CyberShield Phase 2 — UPI / Payment Analysis Rules
 *
 * Checks the supplied UPI ID or payment-related message text.
 * IMPORTANT: This engine never asks for or stores UPI PINs, OTPs,
 * passwords, card PINs, or banking credentials.
 * It does NOT verify the account holder or bank balance.
 * A match is a warning indicator, not proof of fraud.
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * Valid VPAs (Virtual Payment Addresses) end in a known PSP handle.
 * This list is non-exhaustive; new handles are added by NPCI periodically.
 */
const KNOWN_PSP_HANDLES = new Set([
  'okaxis', 'okhdfcbank', 'okicici', 'oksbi',
  'ybl', 'ibl', 'axl',
  'paytm', 'paytmbank',
  'upi', 'npci',
  'freecharge', 'airtel', 'airtelpaymentsbank',
  'postbank', 'mahb', 'barodampay',
  'kotak', 'hsbc', 'citi', 'allbank', 'andb',
  'aubank', 'bandhan', 'boi', 'bob', 'canara', 'central',
  'cbi', 'corporation', 'dcb', 'dlb', 'esfbl', 'equitas',
  'esaf', 'federal', 'idbi', 'idfcbank', 'idfc', 'ikwik',
  'indus', 'jkb', 'jsbp', 'karb', 'kvb', 'lime',
  'lvb', 'mehb', 'nsdl', 'obc', 'pingpay', 'psb',
  'purz', 'rajgovhb', 'rbl', 'sib', 'scb', 'sbi',
  'syndicate', 'tjsb', 'uco', 'unionbank', 'united',
  'utbi', 'vijb', 'yesbank', 'yapl', 'icici',
  'axisbank', 'hdfcbank', 'hdfc',
  'gpay', 'google', 'googlepay',
  'amazonpay',
  'phonepe', 'pockets',
  'slice', 'jupiter', 'fi', 'navi',
  'mobikwik', 'lazypay',
]);

/** UPI VPA format: localpart@handle */
const UPI_REGEX = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$/;

/**
 * Suspicious keywords in the local part of a UPI ID that may indicate fraud.
 */
const SUSPICIOUS_UPI_KEYWORDS = [
  'prize', 'winner', 'lucky', 'reward', 'bonus', 'lottery', 'jackpot',
  'gift', 'free', 'claim', 'award', 'refund-team', 'helpdesk',
  'support', 'custcare', 'care', 'alert', 'security', 'verify',
  'update', 'bank-alert', 'bankingalert',
];

const URGENT_PAYMENT_PHRASES = [
  'pay immediately', 'pay now', 'pay urgently', 'urgent payment', 'send money now',
  'transfer immediately', 'transfer now', 'need money urgently', 'emergency payment',
  'send now', 'pay to get', 'pay to claim', 'pay to receive',
];

const PRIZE_REFUND_PHRASES = [
  'you have won', 'you\'ve won', 'congratulations', 'lottery', 'lucky draw',
  'claim your prize', 'prize money', 'cash prize', 'won ₹', 'won rs.',
  'won inr', 'jackpot', 'refund of ₹', 'refund of rs.', 'refund of inr',
  'cashback of ₹', 'cashback of rs.', 'received ₹', 'received rs.',
  'tax refund', 'government refund', 'get your refund',
];

const SENSITIVE_INFO_PHRASES = [
  'enter your pin', 'enter pin', 'share your pin', 'your upi pin',
  'enter upi pin', 'mpin', 'enter mpin', 'share mpin',
  'enter otp', 'share otp', 'your otp', 'enter your otp',
  'enter password', 'banking password', 'net banking',
  'card number', 'cvv', 'expiry', 'atm pin',
];

const SUSPICIOUS_PAYMENT_INSTRUCTION_PHRASES = [
  'scan qr', 'scan the qr', 'scan and pay', 'pay via qr',
  'send to this upi', 'transfer to upi', 'pay on this id',
  'pay on upi id', 'transfer to this id',
  'collect request', 'pay request', 'decline all collect',
  'never accept collect requests',
  'processing fee', 'handling charge', 'registration fee',
  'security deposit', 'activation charge',
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function matchesAny(lower, phrases) {
  return phrases.some((p) => lower.includes(p.toLowerCase()));
}

function isLikelyUpiId(text) {
  return UPI_REGEX.test(text.trim());
}

// ---------------------------------------------------------------------------
// Rule functions — each receives the raw input string
// ---------------------------------------------------------------------------

function ruleInvalidUpiFormat(text) {
  const trimmed = text.trim();
  // Only check format if it looks like the user intended to enter a UPI ID
  // (short, contains @, no spaces, no line breaks)
  const looksLikeUpi =
    trimmed.includes('@') &&
    !trimmed.includes(' ') &&
    !trimmed.includes('\n') &&
    trimmed.length < 80;

  if (!looksLikeUpi) return null;

  if (!UPI_REGEX.test(trimmed)) {
    return {
      id: 'upi-invalid-format',
      label: 'UPI ID does not match standard format',
      explanation:
        'The entered value appears to be a UPI ID (contains "@") but does not match the standard VPA format (letters/digits/dots/hyphens@handle). A malformed ID may indicate a typo or a fabricated address.',
      weight: 15,
    };
  }

  // Format is valid — check PSP handle
  const handle = trimmed.split('@')[1].toLowerCase();
  if (!KNOWN_PSP_HANDLES.has(handle)) {
    return {
      id: 'upi-unknown-handle',
      label: `Unrecognised UPI payment handle (@${handle})`,
      explanation: `The UPI handle "@${handle}" is not in the list of commonly known NPCI-registered PSP handles. This does not confirm it is fake — new and regional banks issue new handles — but it is worth verifying through the official BHIM or NPCI portal.`,
      weight: 10,
    };
  }

  return null;
}

function ruleSuspiciousUpiKeyword(text) {
  const localPart = text.includes('@') ? text.split('@')[0].toLowerCase() : text.toLowerCase();
  const found = SUSPICIOUS_UPI_KEYWORDS.filter((kw) => localPart.includes(kw));
  if (found.length > 0) {
    return {
      id: 'upi-suspicious-keyword',
      label: `Suspicious keyword in UPI local part ("${found[0]}")`,
      explanation: `The local part of the UPI ID contains "${found[0]}", a term commonly used in fraudulent UPI addresses that impersonate prize desks, customer care, or bank security teams. Legitimate VPAs are typically names or numbers, not descriptive keywords.`,
      weight: 20,
    };
  }
  return null;
}

function ruleUrgentPayment(text) {
  const lower = text.toLowerCase();
  if (matchesAny(lower, URGENT_PAYMENT_PHRASES)) {
    return {
      id: 'upi-urgent-payment',
      label: 'Urgent payment demand in message',
      explanation:
        'The message demands an immediate or urgent payment. Scammers use urgency to prevent victims from verifying the legitimacy of the request. Never make a UPI payment under pressure without independent verification.',
      weight: 20,
    };
  }
  return null;
}

function rulePrizeRefundClaim(text) {
  const lower = text.toLowerCase();
  if (matchesAny(lower, PRIZE_REFUND_PHRASES)) {
    return {
      id: 'upi-prize-refund',
      label: 'Prize, lottery, or refund claim in message',
      explanation:
        'The message claims you have won a prize or are due a refund, and likely asks you to make a small payment or enter credentials to claim it. These are overwhelmingly advance-fee scam or credential-harvesting attempts.',
      weight: 25,
    };
  }
  return null;
}

function ruleSensitiveInfoRequest(text) {
  const lower = text.toLowerCase();
  const found = SENSITIVE_INFO_PHRASES.filter((p) => lower.includes(p.toLowerCase()));
  if (found.length > 0) {
    return {
      id: 'upi-sensitive-info',
      label: 'Sensitive credential request (PIN, OTP, password)',
      explanation: `The message appears to ask for sensitive information ("${found[0]}"). Never share your UPI PIN, MPIN, OTP, ATM PIN, or banking password with anyone, under any circumstances. No legitimate service requires this.`,
      weight: 30,
    };
  }
  return null;
}

function ruleSuspiciousPaymentInstruction(text) {
  const lower = text.toLowerCase();
  const found = SUSPICIOUS_PAYMENT_INSTRUCTION_PHRASES.filter((p) =>
    lower.includes(p.toLowerCase()),
  );
  if (found.length > 0) {
    return {
      id: 'upi-suspicious-instruction',
      label: `Suspicious payment instruction ("${found[0]}")`,
      explanation: `The message contains "${found[0]}", a pattern associated with UPI fraud. Common scams include fake "collect requests", QR code scams (you always LOSE money when you scan to "receive"), and fraudulent processing-fee demands.`,
      weight: 15,
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Exported rule list
// ---------------------------------------------------------------------------

export const UPI_RULES = [
  ruleInvalidUpiFormat,
  ruleSuspiciousUpiKeyword,
  ruleUrgentPayment,
  rulePrizeRefundClaim,
  ruleSensitiveInfoRequest,
  ruleSuspiciousPaymentInstruction,
];
