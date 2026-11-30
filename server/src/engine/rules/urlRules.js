/**
 * CyberShield Phase 3 — URL Analysis Rules (CommonJS)
 * Identical logic to src/engine/urlRules.js — only module syntax changed.
 */

'use strict';

const URL_SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 'goo.gl', 't.co', 'ow.ly', 'is.gd', 'buff.ly',
  'short.link', 'rb.gy', 'cutt.ly', 'tiny.cc', 'shorturl.at', 'lnkd.in',
  'dl.gg', 'urlz.fr', 'v.gd', 'clck.ru', 's.id', 'u.to', 'bl.ink',
]);

const SUSPICIOUS_TLDS = new Set([
  '.xyz', '.top', '.tk', '.pw', '.cc', '.club', '.online', '.site', '.icu',
  '.gq', '.ml', '.cf', '.ga', '.buzz', '.info', '.biz',
]);

const SUSPICIOUS_PATH_KEYWORDS = [
  'verify', 'verification', 'login', 'signin', 'secure', 'account',
  'update', 'banking', 'password', 'credential', 'paypal', 'amazon',
  'google', 'microsoft', 'apple', 'bank', 'wallet', 'confirm', 'auth',
  'otp', 'reset', 'reactivate', 'suspend', 'suspended', 'unlock',
];

const BRAND_LURES = [
  'paypal', 'amazon', 'google', 'microsoft', 'apple', 'netflix',
  'facebook', 'instagram', 'whatsapp', 'sbi', 'hdfc', 'icici',
  'axis', 'kotak', 'rbi', 'npci', 'upi', 'bhim',
];

function ruleNonHttps(parsed) {
  if (parsed.protocol === 'http:') {
    return { id: 'non-https', label: 'Non-HTTPS connection', explanation: 'This URL uses HTTP instead of HTTPS. Legitimate services that handle sensitive data almost always use HTTPS.', weight: 10 };
  }
  return null;
}

function ruleIpHostname(parsed) {
  const ipv4 = /^\d{1,3}(\.\d{1,3}){3}$/;
  const ipv6 = /^\[[\da-fA-F:]+\]$/;
  const host = parsed.hostname;
  if (ipv4.test(host) || ipv6.test(host)) {
    return { id: 'ip-hostname', label: 'IP address used as hostname', explanation: 'The URL uses a raw IP address instead of a domain name. Legitimate websites rarely expose IP-based URLs.', weight: 25 };
  }
  return null;
}

function ruleUrlCredentials(parsed) {
  if (parsed.username || parsed.password) {
    return { id: 'url-credentials', label: 'Credentials embedded in URL', explanation: 'The URL contains a username or password in the address. This is almost never used by legitimate sites.', weight: 20 };
  }
  return null;
}

function ruleUrlShortener(parsed) {
  if (URL_SHORTENERS.has(parsed.hostname.toLowerCase())) {
    return { id: 'url-shortener', label: 'URL shortening service detected', explanation: 'This URL passes through a link-shortening service, which hides the real destination.', weight: 20 };
  }
  return null;
}

function ruleBrandInSubdomain(parsed) {
  const host = parsed.hostname.toLowerCase();
  const parts = host.split('.');
  const actualDomain = parts.slice(-2).join('.');
  const subdomains = parts.slice(0, -2).join('.');
  const found = BRAND_LURES.find((brand) => subdomains.includes(brand) && !actualDomain.startsWith(brand));
  if (found) {
    return { id: 'brand-subdomain', label: `Misleading brand name in subdomain ("${found}")`, explanation: `The subdomain contains "${found}", a well-known brand name, while the actual registered domain is different.`, weight: 20 };
  }
  return null;
}

function ruleSuspiciousTLD(parsed) {
  const host = parsed.hostname.toLowerCase();
  const found = [...SUSPICIOUS_TLDS].find((tld) => host.endsWith(tld));
  if (found) {
    return { id: 'suspicious-tld', label: `Potentially suspicious top-level domain (${found})`, explanation: `The URL uses the "${found}" TLD, which has historically had high rates of abuse.`, weight: 15 };
  }
  return null;
}

function ruleSuspiciousPathKeywords(parsed) {
  const target = (parsed.hostname + parsed.pathname + parsed.search).toLowerCase();
  const found = SUSPICIOUS_PATH_KEYWORDS.filter((kw) => target.includes(kw));
  if (found.length >= 2) {
    return { id: 'suspicious-path-keywords', label: `Multiple phishing-associated keywords in URL (${found.slice(0, 3).join(', ')})`, explanation: `The URL contains ${found.length} terms commonly found in phishing URLs.`, weight: 15 };
  }
  return null;
}

function ruleExcessiveSubdomains(parsed) {
  const parts = parsed.hostname.split('.');
  if (parts.length >= 5) {
    return { id: 'excessive-subdomains', label: `Unusually deep subdomain chain (${parts.length - 2} levels)`, explanation: 'This URL has an unusually large number of subdomain levels.', weight: 10 };
  }
  return null;
}

function ruleVeryLongUrl(rawInput) {
  if (rawInput.length > 200) {
    return { id: 'very-long-url', label: 'Unusually long URL', explanation: `This URL is ${rawInput.length} characters long. Very long URLs may be used to hide the true destination.`, weight: 10 };
  }
  return null;
}

function ruleNumericHeavyHostname(parsed) {
  const host = parsed.hostname.replace(/\./g, '');
  const digits = (host.match(/\d/g) || []).length;
  if (digits / host.length >= 0.5 && host.length > 4) {
    return { id: 'numeric-hostname', label: 'Hostname is heavily numeric', explanation: 'More than half of the hostname characters are digits.', weight: 15 };
  }
  return null;
}

function ruleUnusualPort(parsed) {
  const port = parsed.port ? parseInt(parsed.port, 10) : null;
  if (port !== null && port !== 80 && port !== 443) {
    return { id: 'unusual-port', label: `Non-standard port in URL (:${port})`, explanation: `The URL specifies port ${port}, which is not the standard web port.`, weight: 10 };
  }
  return null;
}

const URL_RULES = [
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

module.exports = { URL_RULES };
