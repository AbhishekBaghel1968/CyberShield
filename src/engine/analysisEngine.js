/**
 * CyberShield Phase 2 — Analysis Engine (Orchestrator)
 *
 * Pure JavaScript module. No React, no side effects, no network calls.
 * All functions are deterministic given the same input.
 *
 * Scoring:
 *   score = Math.min(sum of matched rule weights, 100)
 *   0–29   → "Low Risk Indicators"
 *   30–59  → "Suspicious"
 *   60–100 → "High Risk Indicators"
 *
 * These categories are HEURISTIC labels, not probabilities or legal verdicts.
 * A low score does NOT guarantee safety.
 */

import { URL_RULES } from './urlRules.js';
import { SMS_RULES } from './smsRules.js';
import { EMAIL_RULES } from './emailRules.js';
import { UPI_RULES } from './upiRules.js';

// ---------------------------------------------------------------------------
// Score helpers
// ---------------------------------------------------------------------------

/** Clamp a numeric value to [min, max]. */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** Compute score from a list of matched indicators. */
function computeScore(indicators) {
  const raw = indicators.reduce((sum, ind) => sum + (ind.weight ?? 0), 0);
  return clamp(raw, 0, 100);
}

/** Map a 0–100 score to a human-readable risk category. */
function scoreToCategory(score) {
  if (score >= 60) return 'High Risk Indicators';
  if (score >= 30) return 'Suspicious';
  return 'Low Risk Indicators';
}

/** Shared disclaimer appended to every result. */
const DISCLAIMER =
  'This analysis is performed entirely in your browser using static heuristic rules. ' +
  'It does NOT query any external database, live threat feed, or server. ' +
  'A low score does not guarantee that the content is safe — novel or targeted scams may not match known patterns. ' +
  'A high score indicates the presence of commonly used fraud indicators, but is not proof of criminal intent. ' +
  'Always verify suspicious communications through official channels before taking action.';

// ---------------------------------------------------------------------------
// Result builder
// ---------------------------------------------------------------------------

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

/** Produce contextual next-steps based on risk level. */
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

// ---------------------------------------------------------------------------
// URL Analyser
// ---------------------------------------------------------------------------

/**
 * Analyse a URL string.
 * @param {string} rawInput
 * @returns {object} AnalysisResult
 */
export function analyseUrl(rawInput) {
  const trimmed = (rawInput ?? '').trim();

  if (!trimmed) {
    return buildResult({
      indicators: [],
      noRulesMatched: true,
      nextSteps: ['Please provide a URL to analyse.'],
    });
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return buildResult({
      indicators: [
        {
          id: 'url-parse-error',
          label: 'URL could not be parsed',
          explanation:
            'The provided input could not be parsed as a valid URL. Ensure it includes a scheme (http:// or https://) and a valid hostname.',
          weight: 0,
        },
      ],
      noRulesMatched: false,
      nextSteps: ['Provide a complete URL including http:// or https://.'],
    });
  }

  // Run rules — each returns an indicator object or null
  const indicators = URL_RULES.map((rule) => rule(parsed, trimmed)).filter(Boolean);

  return buildResult({ indicators, noRulesMatched: indicators.length === 0 });
}

// ---------------------------------------------------------------------------
// SMS / WhatsApp Analyser
// ---------------------------------------------------------------------------

/**
 * Analyse a plain-text SMS or WhatsApp message.
 * @param {string} rawInput
 * @returns {object} AnalysisResult
 */
export function analyseSms(rawInput) {
  const text = (rawInput ?? '').trim();

  if (!text || text.length < 3) {
    return buildResult({
      indicators: [],
      noRulesMatched: true,
      nextSteps: ['Please provide the message text to analyse.'],
    });
  }

  const indicators = SMS_RULES.map((rule) => rule(text)).filter(Boolean);

  return buildResult({ indicators, noRulesMatched: indicators.length === 0 });
}

// ---------------------------------------------------------------------------
// Email Analyser
// ---------------------------------------------------------------------------

/**
 * Analyse an email's sender, subject, and body.
 * @param {{ sender: string, subject: string, body: string }} input
 * @returns {object} AnalysisResult
 */
export function analyseEmail({ sender = '', subject = '', body = '' } = {}) {
  const s = sender.trim();
  const sub = subject.trim();
  const b = body.trim();

  if (!s && !sub && !b) {
    return buildResult({
      indicators: [],
      noRulesMatched: true,
      nextSteps: ['Please provide at least the sender address and subject to analyse.'],
    });
  }

  const input = { sender: s, subject: sub, body: b };
  const indicators = EMAIL_RULES.map((rule) => rule(input)).filter(Boolean);

  return buildResult({ indicators, noRulesMatched: indicators.length === 0 });
}

// ---------------------------------------------------------------------------
// UPI / Payment Analyser
// ---------------------------------------------------------------------------

/**
 * Analyse a UPI ID or payment-related message.
 * NEVER pass or store actual PINs, OTPs, or banking credentials.
 * @param {string} rawInput
 * @returns {object} AnalysisResult
 */
export function analyseUpi(rawInput) {
  const text = (rawInput ?? '').trim();

  if (!text || text.length < 3) {
    return buildResult({
      indicators: [],
      noRulesMatched: true,
      nextSteps: ['Please provide a UPI ID or a suspicious payment message to analyse.'],
    });
  }

  const indicators = UPI_RULES.map((rule) => rule(text)).filter(Boolean);

  return buildResult({ indicators, noRulesMatched: indicators.length === 0 });
}
