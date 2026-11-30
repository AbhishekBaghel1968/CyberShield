/**
 * CyberShield — Public UI Cleanup, One-Time Consent, Direct Scan & 422 Regression Tests (Vitest)
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import apiClient from '../services/apiClient';
import { saveScanResult, createFraudIncident, FRAUD_CATEGORIES } from '../services/api';

describe('Public UI Status Cleanup & Policy Routes', () => {
  const publicFiles = [
    'src/components/Footer.jsx',
    'src/components/Hero.jsx',
    'src/components/About.jsx',
    'src/components/UnifiedScanner.jsx',
  ];

  it('removes internal Phase 1/2/3 roadmap and academic minor project notices from public UI components', () => {
    const forbiddenPatterns = [
      /Phase 1/i,
      /Phase 2/i,
      /Phase 3/i,
      /Academic minor project/i,
      /Academic Engineering Project/i,
      /\(Preview\)/i,
      /machine learning heuristics/i,
    ];

    for (const relPath of publicFiles) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      for (const regex of forbiddenPatterns) {
        expect(content, `${relPath} must not match ${regex}`).not.toMatch(regex);
      }
    }
  });

  it('registers Privacy Policy, Terms & Conditions, About, and Protected Scanner routes in App.jsx', () => {
    const appContent = fs.readFileSync(path.resolve(process.cwd(), 'src/App.jsx'), 'utf8');
    expect(appContent).toContain('path="/privacy-policy"');
    expect(appContent).toContain('path="/terms"');
    expect(appContent).toContain('path="/about"');
    expect(appContent).toContain('path="/scanner"');
    expect(appContent).toContain('<ProtectedRoute>');
    expect(appContent).toContain('<ScannerPage />');
  });

  it('UnifiedScanner uses one-time consent, direct fresh GPS on Analyse, duplicate lock, and guaranteed finally cleanup across all 5 tabs', () => {
    const scannerCode = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/UnifiedScanner.jsx'),
      'utf8'
    );
    expect(scannerCode).toContain('OneTimeConsentModal');
    expect(scannerCode).toContain('hasUserAppConsent(user)');
    expect(scannerCode).toContain('inFlightRef');
    expect(scannerCode).toContain('finally {');
    expect(scannerCode).toContain('Retry GPS & Analyse');
    expect(scannerCode).not.toContain('watchPosition');
    expect(scannerCode).not.toContain('allowGeoIpFallback: true');
  });
});

describe('Frontend API Payloads — HTTP 422 Prevention & Incident Separation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('saveScanResult sends clean DTO with lowercase location.status, integer score, and <=512 char summary', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { success: true, data: { id: 101 } },
    });

    const longInput = 'x'.repeat(900);
    await saveScanResult({
      scanType: 'sms',
      riskScore: 74.6,
      riskCategory: 'High Risk Indicators',
      indicators: [{ id: 'urgent', label: 'Urgent message', weight: 25 }],
      inputSummary: longInput,
      location: {
        allowed: true,
        status: 'GRANTED', // Simulating any uppercase caller value
        consentGiven: true,
        source: 'GPS',
        latitude: 19.076,
        longitude: 72.8777,
        accuracy: 15,
        capturedAt: '2026-11-30T10:00:00.000Z',
        guidance: 'Extra UI field that should not leak into API DTO',
      },
    });

    expect(postSpy).toHaveBeenCalledTimes(1);
    const [, sentPayload] = postSpy.mock.calls[0];
    expect(sentPayload.riskScore).toBe(75);
    expect(sentPayload.inputSummary.length).toBe(512);
    expect(sentPayload.requireGps).toBe(true);
    expect(sentPayload.location.status).toBe('granted');
    expect(sentPayload.location.consent).toBe('granted');
    expect(sentPayload.location.consentGiven).toBe(true);
    expect(sentPayload.location.guidance).toBeUndefined();
  });

  it('createFraudIncident posts manual Reported Fraud Location fields without copying GPS telemetry', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { success: true, data: { id: 55 } },
    });

    await createFraudIncident({
      scanId: 101,
      incidentCity: 'Pune',
      incidentState: 'Maharashtra',
      incidentCountry: 'India',
      incidentDate: '2026-11-30',
      fraudCategory: FRAUD_CATEGORIES[0],
      transactionRef: 'REF-991',
      description: 'Received fake courier message requesting card fee.',
    });

    expect(postSpy).toHaveBeenCalledWith('/api/incidents', {
      scanId: 101,
      incidentCity: 'Pune',
      incidentState: 'Maharashtra',
      incidentCountry: 'India',
      incidentDate: '2026-11-30',
      fraudCategory: FRAUD_CATEGORIES[0],
      transactionRef: 'REF-991',
      description: 'Received fake courier message requesting card fee.',
    });
  });
});
