/**
 * CyberShield Phase 2 — URL Analysis Rules
 *
 * Each rule is a pure function: (parsedURL, rawInput) => indicator | null
 * where indicator = { id, label, explanation, weight }
 *
 * Rules do NOT fetch or visit URLs. All checks are structural/heuristic only.
 * A match is a warning indicator, not proof of fraud.
 */

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Known URL shortener hostnames (lowercase). */
const URL_SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 'goo.gl', 't.co', 'ow.ly', 'is.gd', 'buff.ly',
  'short.link', 'rb.gy', 'cutt.ly', 'tiny.cc', 'shorturl.at', 'lnkd.in',
  'dl.gg', 'urlz.fr', 'v.gd', 'clck.ru', 's.id', 'u.to', 'bl.ink',
]);

/** TLDs historically associated with high abuse rates. */
const SUSPICIOUS_TLDS = new Set([
  '.xyz', '.top', '.tk', '.pw', '.cc', '.club', '.online', '.site', '.icu',
  '.gq', '.ml', '.cf', '.ga', '.buzz', '.info', '.biz',
]);

/** Keywords that appear in phishing hostnames / paths. */
const SUSPICIOUS_PATH_KEYWORDS = [
  'verify', 'verification', 'login', 'signin', 'secure', 'account',
  'update', 'banking', 'password', 'credential', 'paypal', 'amazon',
  'google', 'microsoft', 'apple', 'bank', 'wallet', 'confirm', 'auth',
  'otp', 'reset', 'reactivate', 'suspend', 'suspended', 'unlock',
];

/** Well-known brand names used as lure subdomains. */
const BRAND_LURES = [
  'paypal', 'amazon', 'google', 'microsoft', 'apple', 'netflix',
  'facebook', 'instagram', 'whatsapp', 'sbi', 'hdfc', 'icici',
  'axis', 'kotak', 'rbi', 'npci', 'upi', 'bhim',
];

// ---------------------------------------------------------------------------
// Rule functions
// ---------------------------------------------------------------------------

function ruleNonHttps(parsed) {
  if (parsed.protocol === 'http:') {
    return {
      id: 'non-https',
      label: 'Non-HTTPS connection',
      explanation:
        'This URL uses HTTP instead of HTTPS. Legitimate services that handle sensitive data almost always use HTTPS. HTTP does not encrypt data in transit, but its use alone does not confirm fraud.',
      weight: 10,
    };
  }
  return null;
}

function ruleIpHostname(parsed) {
  // IPv4
  const ipv4 = /^\d{1,3}(\.\d{1,3}){3}$/;
  // IPv6 in brackets
  const ipv6 = /^\[[\da-fA-F:]+\]$/;
  const host = parsed.hostname;
  if (ipv4.test(host) || ipv6.test(host)) {
    return {
      id: 'ip-hostname',
      label: 'IP address used as hostname',
      explanation:
        'The URL uses a raw IP address instead of a domain name. Legitimate websites rarely expose IP-based URLs to end users; this pattern is common in phishing and malware distribution.',
      weight: 25,
    };
  }
  return null;
}

function ruleUrlCredentials(parsed) {
  if (parsed.username || parsed.password) {
    return {
      id: 'url-credentials',
      label: 'Credentials embedded in URL',
      explanation:
        'The URL contains a username or password in the address (e.g., user:pass@host). This is almost never used by legitimate sites and can be used to trick users about where the link leads.',
      weight: 20,
    };
  }
  return null;
}

function ruleUrlShortener(parsed) {
  if (URL_SHORTENERS.has(parsed.hostname.toLowerCase())) {
    return {
      id: 'url-shortener',
      label: 'URL shortening service detected',
      explanation:
        'This URL passes through a link-shortening service, which hides the real destination. Scammers frequently use shorteners to disguise malicious links. Always preview the destination before clicking.',
      weight: 20,
    };
  }
  return null;
}

function ruleBrandInSubdomain(parsed) {
  const host = parsed.hostname.toLowerCase();
  const parts = host.split('.');
  // The actual domain is the last two parts (e.g., example.com)
  const actualDomain = parts.slice(-2).join('.');
  const subdomains = parts.slice(0, -2).join('.');

  const found = BRAND_LURES.find(
    (brand) =>
      subdomains.includes(brand) && !actualDomain.startsWith(brand),
  );
  if (found) {
    return {
      id: 'brand-subdomain',
      label: `Misleading brand name in subdomain ("${found}")`,
      explanation: `The subdomain contains "${found}", a well-known brand name, while the actual registered domain is different. Attackers use this technique to make phishing URLs appear legitimate at a glance.`,
      weight: 20,
    };
  }
  return null;
}

function ruleSuspiciousTLD(parsed) {
  const host = parsed.hostname.toLowerCase();
  const found = [...SUSPICIOUS_TLDS].find((tld) => host.endsWith(tld));
  if (found) {
    return {
      id: 'suspicious-tld',
      label: `Potentially suspicious top-level domain (${found})`,
      explanation: `The URL uses the "${found}" TLD, which has historically had high rates of abuse. Many legitimate sites also use this TLD, so this is a weak indicator by itself.`,
      weight: 15,
    };
  }
  return null;
}

function ruleSuspiciousPathKeywords(parsed) {
  const target = (parsed.hostname + parsed.pathname + parsed.search).toLowerCase();
  const found = SUSPICIOUS_PATH_KEYWORDS.filter((kw) => target.includes(kw));
  if (found.length >= 2) {
    return {
      id: 'suspicious-path-keywords',
      label: `Multiple phishing-associated keywords in URL (${found.slice(0, 3).join(', ')})`,
      explanation: `The URL contains ${found.length} terms commonly found in phishing URLs (e.g., "${found[0]}", "${found[1]}"). Individually these words may be benign, but their combination in a URL is a recognised phishing indicator.`,
      weight: 15,
    };
  }
  return null;
}

function ruleExcessiveSubdomains(parsed) {
  const parts = parsed.hostname.split('.');
  if (parts.length >= 5) {
    return {
      id: 'excessive-subdomains',
      label: `Unusually deep subdomain chain (${parts.length - 2} levels)`,
      explanation:
        'This URL has an unusually large number of subdomain levels. Phishing pages sometimes use long subdomain chains to make a fake URL look like a legitimate one.',
      weight: 10,
    };
  }
  return null;
}

function ruleVeryLongUrl(rawInput) {
  if (rawInput.length > 200) {
    return {
      id: 'very-long-url',
      label: 'Unusually long URL',
      explanation: `This URL is ${rawInput.length} characters long. Very long URLs may be used to hide the true destination or to overflow browser address bars.`,
      weight: 10,
    };
  }
  return null;
}

function ruleNumericHeavyHostname(parsed) {
  const host = parsed.hostname.replace(/\./g, '');
  const digits = (host.match(/\d/g) || []).length;
  if (digits / host.length >= 0.5 && host.length > 4) {
    return {
      id: 'numeric-hostname',
      label: 'Hostname is heavily numeric',
      explanation:
        'More than half of the hostname characters are digits. Legitimate domain names are usually word-based; heavily numeric hostnames can indicate dynamically generated phishing infrastructure.',
      weight: 15,
    };
  }
  return null;
}

function ruleUnusualPort(parsed) {
  const port = parsed.port ? parseInt(parsed.port, 10) : null;
  if (port !== null && port !== 80 && port !== 443) {
    return {
      id: 'unusual-port',
      label: `Non-standard port in URL (:${port})`,
      explanation: `The URL specifies port ${port}, which is not the standard web port (80 or 443). Legitimate services rarely expose URLs with unusual ports to end users.`,
      weight: 10,
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Exported rule list
// ---------------------------------------------------------------------------

export const URL_RULES = [
  (p, raw) => ruleNonHttps(p),
  (p, raw) => ruleIpHostname(p),
  (p, raw) => ruleUrlCredentials(p),
  (p, raw) => ruleUrlShortener(p),
  (p, raw) => ruleBrandInSubdomain(p),
  (p, raw) => ruleSuspiciousTLD(p),
  (p, raw) => ruleSuspiciousPathKeywords(p),
  (p, raw) => ruleExcessiveSubdomains(p),
  (p, raw) => ruleVeryLongUrl(raw),
  (p, raw) => ruleNumericHeavyHostname(p),
  (p, raw) => ruleUnusualPort(p),
];
