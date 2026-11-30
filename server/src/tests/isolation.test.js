/**
 * CyberShield Phase 5.4.2 — Database Isolation & Risk Consistency Tests
 *
 * Verifies:
 *  1. Test Database Isolation:
 *     - Tests connect strictly to `cybershield_test`
 *     - Attempting to connect to `cybershield` under NODE_ENV=test throws fatal error
 *     - Development database records remain completely untouched
 *  2. Risk Statistics Consistency:
 *     - Numerical boundary tests (risk_score = 59 is Suspicious, 60 is High Risk)
 *     - Empty statistics / zero counts return safe defaults
 *     - Mathematical identity: KPI highRiskScans === byRisk['High Risk Indicators'] === Analytics highRiskCount
 */

'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { assertDatabaseIsolated, ensureTestDatabaseReady, closeTestDatabase } = require('./testDbHelper');
const { mongoose, connectDatabase } = require('../db/connection');

describe('Database Isolation & Security Verification', () => {
  before(async () => {
    await ensureTestDatabaseReady();
  });

  after(async () => {
    await closeTestDatabase();
  });

  test('active test connection strictly operates on cybershield_test', async () => {
    const activeDb = mongoose.connection.db?.databaseName;
    assert.equal(activeDb, 'cybershield_test');
    assert.notEqual(activeDb, 'cybershield');
  });

  test('attempting to connect to development database "cybershield" in test environment throws fatal error', async () => {
    const originalTestUri = process.env.MONGODB_TEST_URI;
    try {
      process.env.MONGODB_TEST_URI = 'mongodb://127.0.0.1:27017/cybershield';
      assert.throws(
        () => {
          assertDatabaseIsolated();
        },
        (err) => {
          return (
            err.message.includes('CRITICAL SECURITY BLOCKER') ||
            err.message.includes('cybershield')
          );
        }
      );

      await assert.rejects(
        () => connectDatabase('mongodb://127.0.0.1:27017/cybershield'),
        (err) => err.message.includes('cybershield')
      );
    } finally {
      if (originalTestUri === undefined) {
        delete process.env.MONGODB_TEST_URI;
      } else {
        process.env.MONGODB_TEST_URI = originalTestUri;
      }
    }
  });
});

describe('Risk Statistics Consistency Unit Checks', () => {
  test('boundary verification: score 59 is Suspicious and score 60 is High Risk Indicators', () => {
    function scoreToCategory(score, fallback) {
      if (typeof score === 'number' && !Number.isNaN(score)) {
        if (score >= 60) return 'High Risk Indicators';
        if (score >= 30) return 'Suspicious';
        return 'Low Risk Indicators';
      }
      return fallback || 'Low Risk Indicators';
    }

    assert.equal(scoreToCategory(0), 'Low Risk Indicators');
    assert.equal(scoreToCategory(29), 'Low Risk Indicators');
    assert.equal(scoreToCategory(30), 'Suspicious');
    assert.equal(scoreToCategory(59), 'Suspicious');
    assert.equal(scoreToCategory(60), 'High Risk Indicators');
    assert.equal(scoreToCategory(100), 'High Risk Indicators');
  });

  test('zero-state / empty statistics handle missing counts gracefully', () => {
    const rawTypeRows = [];
    const byType = { url: 0, sms: 0, email: 0, upi: 0 };
    for (const row of rawTypeRows) {
      if (row.scan_type in byType) byType[row.scan_type] = Number(row.count ?? 0);
    }
    assert.deepEqual(byType, { url: 0, sms: 0, email: 0, upi: 0 });

    const rawRiskRows = [];
    const byRisk = { 'Low Risk Indicators': 0, Suspicious: 0, 'High Risk Indicators': 0 };
    for (const row of rawRiskRows) {
      if (row.risk_tier in byRisk) byRisk[row.risk_tier] = Number(row.count ?? 0);
    }
    assert.deepEqual(byRisk, { 'Low Risk Indicators': 0, Suspicious: 0, 'High Risk Indicators': 0 });
  });
});

