/**
 * CyberShield Phase 3 — Analysis Engine (Node.js CommonJS copy)
 *
 * This file is a CommonJS-compatible port of the browser engine at
 * src/engine/analysisEngine.js. The scoring logic, rule functions, and
 * result structure are IDENTICAL — no rules have been duplicated or altered.
 *
 * Why a separate copy?
 *   The frontend engine uses ES module syntax (import/export) which is
 *   incompatible with the server's CommonJS module system without a build
 *   step. Node 18+ supports the global URL constructor natively, so no
 *   other change is required.
 *
 * Maintenance rule: if scoring rules change in the frontend engine, update
 * the corresponding rule file here too (urlRules.js, smsRules.js, etc.).
 *
 * The backend uses this engine only to VALIDATE that submitted results are
 * plausible and to re-derive the category string. It does NOT visit URLs
 * or make any network requests.
 */

'use strict';

const { URL_RULES } = require('./rules/urlRules');
const { SMS_RULES } = require('./rules/smsRules');
const { EMAIL_RULES } = require('./rules/emailRules');
const { UPI_RULES } = require('./rules/upiRules');

// ── Score helpers ─────────────────────────────────────────────────────────

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function computeScore(indicators) {
  const raw = indicators.reduce((sum, ind) => sum + (ind.weight ?? 0), 0);
  return clamp(raw, 0, 100);
}

function scoreToCategory(score) {
  if (score >= 60) return 'High Risk Indicators';
  if (score >= 30) return 'Suspicious';
  return 'Low Risk Indicators';
}

const DISCLAIMER =
  'This analysis is performed using static heuristic rules. ' +
  'It does NOT query any external database, live threat feed, or network resource. ' +
  'A low score does not guarantee safety. Always verify suspicious communications through official channels.';

// ── Result builder ────────────────────────────────────────────────────────

function buildResult({ indicators, noRulesMatched = false, nextSteps }) {
  const score = computeScore(indicators);
  const category = scoreToCategory(score);
  return {
    score,
    category,
    indicators,
    noRulesMatched: noRulesMatched && indicators.length === 0,
    nextSteps: nextSteps ?? defaultNextSteps(score, category),
    disclaimer: DISCLAIMER,
  };
}

function defaultNextSteps(score, category) {
  const common = [
    'Do not click any links in the content without verifying the destination independently.',
    'Do not share OTPs, PINs, passwords, or personal information with anyone.',
    'When in doubt, contact the organisation directly using their official website or phone number.',
  ];

  if (category === 'High Risk Indicators') {
    return [
      'Treat this content as highly suspicious — do not act on any instructions it contains.',
      'Report this to the National Cyber Crime Helpline (1930) or cybercrime.gov.in.',
      'If any credentials or money were already shared, contact your bank immediately.',
      ...common,
    ];
  }
  if (category === 'Suspicious') {
    return [
      'Exercise caution — several risk indicators were detected.',
      'Independently verify the sender or source through official channels before responding.',
      ...common,
    ];
  }
  return [
    'No significant risk indicators were detected with the current rule set.',
    'This does not guarantee the content is safe — always apply caution.',
    ...common,
  ];
}

// ── Analysers ─────────────────────────────────────────────────────────────

function analyseUrl(rawInput) {
  const trimmed = (rawInput ?? '').trim();
  if (!trimmed) {
    return buildResult({ indicators: [], noRulesMatched: true, nextSteps: ['Please provide a URL to analyse.'] });
  }

  let parsed;
  try {
    parsed = new URL(trimmed); // Node 18+ global URL
  } catch {
    return buildResult({
      indicators: [{ id: 'url-parse-error', label: 'URL could not be parsed', explanation: 'The input could not be parsed as a valid URL.', weight: 0 }],
      noRulesMatched: false,
      nextSteps: ['Provide a complete URL including http:// or https://.'],
    });
  }

  const indicators = URL_RULES.map((rule) => rule(parsed, trimmed)).filter(Boolean);
  return buildResult({ indicators, noRulesMatched: indicators.length === 0 });
}

function analyseSms(rawInput) {
  const text = (rawInput ?? '').trim();
  if (!text || text.length < 3) {
    return buildResult({ indicators: [], noRulesMatched: true, nextSteps: ['Please provide the message text to analyse.'] });
  }
  const indicators = SMS_RULES.map((rule) => rule(text)).filter(Boolean);
  return buildResult({ indicators, noRulesMatched: indicators.length === 0 });
}

function analyseEmail({ sender = '', subject = '', body = '' } = {}) {
  const s = sender.trim();
  const sub = subject.trim();
  const b = body.trim();
  if (!s && !sub && !b) {
    return buildResult({ indicators: [], noRulesMatched: true, nextSteps: ['Please provide at least the sender address and subject.'] });
  }
  const input = { sender: s, subject: sub, body: b };
  const indicators = EMAIL_RULES.map((rule) => rule(input)).filter(Boolean);
  return buildResult({ indicators, noRulesMatched: indicators.length === 0 });
}

function analyseUpi(rawInput) {
  const text = (rawInput ?? '').trim();
  if (!text || text.length < 3) {
    return buildResult({ indicators: [], noRulesMatched: true, nextSteps: ['Please provide a UPI ID or payment message.'] });
  }
  const indicators = UPI_RULES.map((rule) => rule(text)).filter(Boolean);
  return buildResult({ indicators, noRulesMatched: indicators.length === 0 });
}

module.exports = { analyseUrl, analyseSms, analyseEmail, analyseUpi, scoreToCategory };
