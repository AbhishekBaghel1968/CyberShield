/**
 * CyberShield Phase 2 — Analysis Engine Test Suite (Vitest)
 *
 * All test cases are deterministic. No real personal information is used.
 * Tests cover:
 *  - Benign and suspicious inputs for all four scanners
 *  - Invalid and empty inputs
 *  - Case-insensitive keyword matching
 *  - Multiple indicator detection
 *  - Score boundaries and cap at 100
 *  - No-rules-matched state
 *  - Reset (state clears) is tested structurally via re-invocation with clean input
 */

import { describe, it, expect } from 'vitest';
import { analyseUrl, analyseSms, analyseEmail, analyseUpi } from '../engine/analysisEngine.js';

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function expectCategory(result, expected) {
  expect(result.category).toBe(expected);
}

function hasIndicator(result, id) {
  return result.indicators.some((ind) => ind.id === id);
}

// ---------------------------------------------------------------------------
// URL Analyser
// ---------------------------------------------------------------------------

describe('analyseUrl', () => {
  it('returns low-risk for a benign HTTPS URL', () => {
    const r = analyseUrl('https://www.example.com/about');
    expect(r.score).toBeLessThan(30);
    expectCategory(r, 'Low Risk Indicators');
    expect(r.indicators.length).toBe(0);
    expect(r.noRulesMatched).toBe(true);
  });

  it('detects non-HTTPS scheme', () => {
    const r = analyseUrl('http://www.example.com/about');
    expect(hasIndicator(r, 'non-https')).toBe(true);
  });

  it('flags IPv4 hostname', () => {
    const r = analyseUrl('http://192.168.1.1/admin/login');
    expect(hasIndicator(r, 'ip-hostname')).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(30);
  });

  it('flags URL shortener', () => {
    const r = analyseUrl('https://bit.ly/3xABcde');
    expect(hasIndicator(r, 'url-shortener')).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(20);
  });

  it('flags embedded URL credentials', () => {
    const r = analyseUrl('http://admin:password@192.168.1.1/panel');
    expect(hasIndicator(r, 'url-credentials')).toBe(true);
    expect(hasIndicator(r, 'ip-hostname')).toBe(true);
  });

  it('flags brand in subdomain', () => {
    const r = analyseUrl('https://sbi.secure-update-now.xyz/login');
    expect(hasIndicator(r, 'brand-subdomain')).toBe(true);
  });

  it('flags suspicious TLD', () => {
    const r = analyseUrl('https://mybank.xyz/verify');
    expect(hasIndicator(r, 'suspicious-tld')).toBe(true);
  });

  it('flags multiple suspicious path keywords', () => {
    const r = analyseUrl('https://secure-banking-login.xyz/verify/account');
    expect(hasIndicator(r, 'suspicious-path-keywords')).toBe(true);
  });

  it('flags very long URL', () => {
    const long = 'https://example.com/' + 'a'.repeat(190);
    const r = analyseUrl(long);
    expect(hasIndicator(r, 'very-long-url')).toBe(true);
  });

  it('flags unusual port', () => {
    const r = analyseUrl('https://example.com:8443/login');
    expect(hasIndicator(r, 'unusual-port')).toBe(true);
  });

  it('returns score capped at 100 for a worst-case URL', () => {
    // IP + HTTP + credentials + shortener-TLD would stack up
    const r = analyseUrl('http://admin:pass@192.168.0.1:9090/verify/account/login?otp=1');
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.score).toBeGreaterThanOrEqual(60);
    expectCategory(r, 'High Risk Indicators');
  });

  it('returns parse error indicator for invalid URL', () => {
    const r = analyseUrl('not-a-url-at-all');
    expect(hasIndicator(r, 'url-parse-error')).toBe(true);
    expect(r.score).toBe(0);
  });

  it('handles empty input gracefully', () => {
    const r = analyseUrl('');
    expect(r.score).toBe(0);
    expect(r.noRulesMatched).toBe(true);
  });

  it('handles whitespace-only input gracefully', () => {
    const r = analyseUrl('   ');
    expect(r.score).toBe(0);
    expect(r.noRulesMatched).toBe(true);
  });

  it('is case-insensitive for URL shortener check', () => {
    const r = analyseUrl('https://BIT.LY/abc123');
    expect(hasIndicator(r, 'url-shortener')).toBe(true);
  });

  it('includes required result fields', () => {
    const r = analyseUrl('https://example.com');
    expect(r).toHaveProperty('score');
    expect(r).toHaveProperty('category');
    expect(r).toHaveProperty('indicators');
    expect(r).toHaveProperty('nextSteps');
    expect(r).toHaveProperty('disclaimer');
    expect(Array.isArray(r.indicators)).toBe(true);
    expect(Array.isArray(r.nextSteps)).toBe(true);
  });

  it('re-invocation with clean input behaves like reset', () => {
    // Simulate reset: call the engine again with a clean input
    const r1 = analyseUrl('http://192.168.1.1/login');
    const r2 = analyseUrl('https://www.example.com');
    expect(r1.score).toBeGreaterThan(r2.score);
    expect(r2.category).toBe('Low Risk Indicators');
  });
});

// ---------------------------------------------------------------------------
// SMS Analyser
// ---------------------------------------------------------------------------

describe('analyseSms', () => {
  it('returns low-risk for a benign message', () => {
    const r = analyseSms('Call me back when you are free. Thanks!');
    expect(r.score).toBeLessThan(30);
    expectCategory(r, 'Low Risk Indicators');
  });

  it('detects urgency language', () => {
    const r = analyseSms('URGENT: Please call us immediately regarding your account.');
    expect(hasIndicator(r, 'sms-urgency')).toBe(true);
  });

  it('detects account suspension threat', () => {
    const r = analyseSms('Your account has been suspended. Verify now to restore access.');
    expect(hasIndicator(r, 'sms-suspension')).toBe(true);
  });

  it('detects OTP solicitation', () => {
    const r = analyseSms('Please share your OTP with our agent to complete KYC.');
    expect(hasIndicator(r, 'sms-credential-request')).toBe(true);
  });

  it('detects suspicious link', () => {
    const r = analyseSms('Click here: http://sbi-verify.net to verify your account.');
    expect(hasIndicator(r, 'sms-link')).toBe(true);
  });

  it('detects prize / lottery claim', () => {
    const r = analyseSms('Congratulations! You have won ₹1,00,000 in our lucky draw.');
    expect(hasIndicator(r, 'sms-prize')).toBe(true);
  });

  it('detects impersonation', () => {
    const r = analyseSms('This is a message from SBI Bank. Your card is blocked.');
    expect(hasIndicator(r, 'sms-impersonation')).toBe(true);
  });

  it('detects immediate payment demand', () => {
    const r = analyseSms('Pay now ₹499 to unblock your SIM card immediately.');
    expect(hasIndicator(r, 'sms-immediate-payment')).toBe(true);
  });

  it('classifies full phishing SMS as high risk', () => {
    const r = analyseSms(
      'Urgent! Your SBI account has been suspended. Verify OTP immediately to avoid permanent block. Click here: http://sbi-verify.net',
    );
    expect(r.score).toBeGreaterThanOrEqual(60);
    expectCategory(r, 'High Risk Indicators');
    expect(r.indicators.length).toBeGreaterThanOrEqual(3);
  });

  it('is case-insensitive for keyword matching', () => {
    const r = analyseSms('CONGRATULATIONS you have WON a cash prize!');
    expect(hasIndicator(r, 'sms-prize')).toBe(true);
  });

  it('handles empty input gracefully', () => {
    const r = analyseSms('');
    expect(r.score).toBe(0);
    expect(r.noRulesMatched).toBe(true);
  });

  it('handles very short input gracefully', () => {
    const r = analyseSms('Hi');
    expect(r.score).toBe(0);
  });

  it('caps score at 100', () => {
    const r = analyseSms(
      'URGENT: Your account has been suspended! Share OTP immediately. Congratulations you won ₹50,000. Pay now ₹99 processing fee. Click here: http://fake.xyz. SBI Bank team.',
    );
    expect(r.score).toBeLessThanOrEqual(100);
  });
});

// ---------------------------------------------------------------------------
// Email Analyser
// ---------------------------------------------------------------------------

describe('analyseEmail', () => {
  it('returns low-risk for a benign email', () => {
    const r = analyseEmail({
      sender: 'alice@example.com',
      subject: 'Meeting tomorrow',
      body: 'Hi Bob, just checking if you are available for the 3pm meeting.',
    });
    expect(r.score).toBeLessThan(30);
    expectCategory(r, 'Low Risk Indicators');
  });

  it('flags free email provider with authority claim', () => {
    const r = analyseEmail({
      sender: 'security-alert@gmail.com',
      subject: 'Account security notice',
      body: 'Your bank account requires immediate verification.',
    });
    expect(hasIndicator(r, 'email-free-domain-authority')).toBe(true);
  });

  it('flags suspicious sender domain pattern', () => {
    const r = analyseEmail({
      sender: 'noreply@secure-bank-update-2024.xyz',
      subject: 'Important Notice',
      body: 'Please update your details.',
    });
    expect(hasIndicator(r, 'email-suspicious-sender-domain')).toBe(true);
  });

  it('flags urgency in subject', () => {
    const r = analyseEmail({
      sender: 'info@somesite.com',
      subject: 'Urgent Action Required: Verify your account immediately',
      body: 'Please respond.',
    });
    expect(hasIndicator(r, 'email-urgent-subject')).toBe(true);
  });

  it('flags suspension threat in body', () => {
    const r = analyseEmail({
      sender: 'support@somesite.com',
      subject: 'Account Notice',
      body: 'Your account will be suspended if you do not verify within 24 hours.',
    });
    expect(hasIndicator(r, 'email-suspension-body')).toBe(true);
  });

  it('flags OTP/credential request in body', () => {
    const r = analyseEmail({
      sender: 'noreply@bank.com',
      subject: 'Security Check',
      body: 'Please verify your OTP to continue using your account.',
    });
    expect(hasIndicator(r, 'email-credential-request')).toBe(true);
  });

  it('flags suspicious link in body', () => {
    const r = analyseEmail({
      sender: 'info@somesite.com',
      subject: 'Verify',
      body: 'Click here to verify your account: http://fake-login.net/auth',
    });
    expect(hasIndicator(r, 'email-body-link')).toBe(true);
  });

  it('flags prize claim', () => {
    const r = analyseEmail({
      sender: 'reward@prize.com',
      subject: 'Congratulations',
      body: 'You have won a cash prize of ₹2,00,000 in our lottery.',
    });
    expect(hasIndicator(r, 'email-prize')).toBe(true);
  });

  it('classifies full phishing email as high risk', () => {
    const r = analyseEmail({
      sender: 'security-alert@update-bank-access.com',
      subject: 'Urgent Action Required: Account Suspension in 24 Hours',
      body: 'Dear Customer, we identified multiple unverified login attempts. To prevent permanent suspension, click here to verify your OTP immediately. http://fake-bank-portal.net/verify',
    });
    expect(r.score).toBeGreaterThanOrEqual(60);
    expectCategory(r, 'High Risk Indicators');
    expect(r.indicators.length).toBeGreaterThanOrEqual(3);
  });

  it('handles empty input gracefully', () => {
    const r = analyseEmail({});
    expect(r.score).toBe(0);
    expect(r.noRulesMatched).toBe(true);
  });

  it('caps score at 100', () => {
    const r = analyseEmail({
      sender: 'security@gmail.com',
      subject: 'Urgent Action Required: Account suspended',
      body: 'Your account will be suspended. Click here to verify your OTP: http://phish.xyz. You have won ₹50,000! Pay now to claim. Enter your password and card number.',
    });
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.score).toBeGreaterThanOrEqual(60);
  });
});

// ---------------------------------------------------------------------------
// UPI Analyser
// ---------------------------------------------------------------------------

describe('analyseUpi', () => {
  it('returns low-risk for a valid benign UPI ID', () => {
    const r = analyseUpi('john.doe@oksbi');
    expect(r.score).toBeLessThan(30);
    expectCategory(r, 'Low Risk Indicators');
  });

  it('flags suspicious keyword in UPI local part', () => {
    const r = analyseUpi('prizewinners@ybl');
    expect(hasIndicator(r, 'upi-suspicious-keyword')).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(20);
  });

  it('flags unknown UPI handle', () => {
    const r = analyseUpi('someone@unknownpsp');
    expect(hasIndicator(r, 'upi-unknown-handle')).toBe(true);
  });

  it('flags invalid UPI format when it looks like a UPI ID', () => {
    const r = analyseUpi('not_valid@');
    expect(hasIndicator(r, 'upi-invalid-format')).toBe(true);
  });

  it('flags urgent payment demand in message', () => {
    const r = analyseUpi('Pay immediately to avoid service disruption. Transfer ₹500 now.');
    expect(hasIndicator(r, 'upi-urgent-payment')).toBe(true);
  });

  it('flags prize/refund claim in message', () => {
    const r = analyseUpi('You have received a refund of ₹50,000. Claim it by scanning QR.');
    expect(hasIndicator(r, 'upi-prize-refund')).toBe(true);
  });

  it('flags sensitive info request (MPIN/OTP)', () => {
    const r = analyseUpi('Enter MPIN to claim your refund from our security team.');
    expect(hasIndicator(r, 'upi-sensitive-info')).toBe(true);
  });

  it('flags suspicious payment instruction (scan QR)', () => {
    const r = analyseUpi('Scan QR code to receive your cashback amount instantly.');
    expect(hasIndicator(r, 'upi-suspicious-instruction')).toBe(true);
  });

  it('classifies full scam payment message as high risk', () => {
    const r = analyseUpi(
      'You have received ₹50,000. Scan QR and enter MPIN to claim your refund from our security team.',
    );
    expect(r.score).toBeGreaterThanOrEqual(60);
    expectCategory(r, 'High Risk Indicators');
    expect(r.indicators.length).toBeGreaterThanOrEqual(2);
  });

  it('is case-insensitive for keyword matching', () => {
    const r = analyseUpi('PRIZE@ybl');
    expect(hasIndicator(r, 'upi-suspicious-keyword')).toBe(true);
  });

  it('handles empty input gracefully', () => {
    const r = analyseUpi('');
    expect(r.score).toBe(0);
    expect(r.noRulesMatched).toBe(true);
  });

  it('handles whitespace-only input gracefully', () => {
    const r = analyseUpi('   ');
    expect(r.score).toBe(0);
  });

  it('caps score at 100', () => {
    const r = analyseUpi(
      'URGENT: Enter MPIN now! Scan QR. You have won ₹1,00,000 refund. Pay ₹99 processing fee immediately. prizedesk@unknownpsp',
    );
    expect(r.score).toBeLessThanOrEqual(100);
  });

  it('does not store or request actual PINs (structural check — engine accepts only text)', () => {
    // The engine function just processes the text string — it doesn't store anything.
    // This test verifies the function returns a result object, not a storage mechanism.
    const r = analyseUpi('Enter your PIN');
    expect(typeof r).toBe('object');
    expect(r).not.toHaveProperty('pin');
    expect(r).not.toHaveProperty('storedInput');
  });
});

// ---------------------------------------------------------------------------
// Score boundary tests (cross-scanner)
// ---------------------------------------------------------------------------

describe('Score boundaries', () => {
  it('score is never negative', () => {
    [analyseUrl('https://example.com'), analyseSms('Hello!'), analyseEmail({}), analyseUpi('')].forEach((r) => {
      expect(r.score).toBeGreaterThanOrEqual(0);
    });
  });

  it('score is never greater than 100', () => {
    const worstUrl = 'http://admin:pass@192.168.0.1:9090/verify/account/login?otp=1&token=x&bank=sbi';
    const worstSms = 'URGENT: Your account has been suspended! Share OTP immediately. Congratulations you won ₹50,000. Pay now ₹99. Click here: http://fake.xyz. SBI Bank team.';
    const worstEmail = {
      sender: 'security@gmail.com',
      subject: 'Urgent Action Required: Account suspended immediately',
      body: 'Your account will be suspended. Click here to verify your OTP: http://phish.xyz. You have won ₹50,000! Pay now. Enter your card number and cvv.',
    };
    const worstUpi = 'URGENT: Enter MPIN now! Scan QR. You have won ₹1,00,000. Pay ₹99 fee. prizedesk@unknownpsp';

    [
      analyseUrl(worstUrl),
      analyseSms(worstSms),
      analyseEmail(worstEmail),
      analyseUpi(worstUpi),
    ].forEach((r) => {
      expect(r.score).toBeLessThanOrEqual(100);
    });
  });

  it('score 0–29 maps to Low Risk Indicators', () => {
    const r = analyseUrl('https://example.com');
    expect(r.score).toBeLessThan(30);
    expect(r.category).toBe('Low Risk Indicators');
  });

  it('score 30–59 maps to Suspicious', () => {
    // A URL shortener (20) + non-HTTPS (10) → 30 = Suspicious boundary
    const r = analyseUrl('http://bit.ly/somelink');
    expect(r.score).toBeGreaterThanOrEqual(30);
    expect(r.category).toBe('Suspicious');
  });

  it('score ≥60 maps to High Risk Indicators', () => {
    const r = analyseUrl('http://admin:pass@192.168.0.1/login');
    expect(r.score).toBeGreaterThanOrEqual(60);
    expect(r.category).toBe('High Risk Indicators');
  });
});
