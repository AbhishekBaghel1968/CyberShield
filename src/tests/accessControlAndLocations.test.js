/**
 * CyberShield — Public UI Cleanup, Auth-Gate & Incident Payload Tests (Vitest)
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
    'src/components/FutureFeatureModal.jsx',
    'src/components/UnifiedScanner.jsx',
    'src/components/AnalysisCards.jsx',
    'src/components/EmailAnalysisForm.jsx',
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

  it('UnifiedScanner enforces auth gate for logged-out visitors and mandatory GPS gate without watchPosition', () => {
    const scannerCode = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/UnifiedScanner.jsx'),
      'utf8'
    );
    expect(scannerCode).toContain('ScannerAuthGate');
    expect(scannerCode).toContain('Allow Location & Continue');
    expect(scannerCode).toContain('Retry Permission');
    expect(scannerCode).toContain('Cancel / Return');
    expect(scannerCode).not.toContain('watchPosition');
    expect(scannerCode).not.toContain('allowGeoIpFallback: true');
  });
});

describe('Frontend API Payloads (Mandatory GPS & Separate Fraud Incidents)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('saveScanResult includes requireGps: true by default alongside fresh GPS payload', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { success: true, data: { id: 101 } },
    });

    await saveScanResult({
      scanType: 'url',
      riskScore: 75,
      riskCategory: 'High Risk Indicators',
      indicators: [{ id: 'ip_host', label: 'Raw IP host', weight: 40 }],
      inputSummary: 'http://198.51.100.1/login',
      location: {
        consentGiven: true,
        source: 'GPS',
        latitude: 19.076,
        longitude: 72.8777,
        accuracy: 15,
        capturedAt: '2026-11-30T10:00:00.000Z',
      },
    });

    expect(postSpy).toHaveBeenCalledTimes(1);
    const [, sentPayload] = postSpy.mock.calls[0];
    expect(sentPayload.requireGps).toBe(true);
    expect(sentPayload.location.requireGps).toBe(true);
    expect(sentPayload.location.source).toBe('GPS');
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
