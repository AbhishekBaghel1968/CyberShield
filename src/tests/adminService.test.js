/**
 * CyberShield Phase 5.4 — Frontend Admin Service & Integration Tests (Vitest)
 *
 * Verifies frontend admin services, query parameter formatting, error normalisation,
 * and security constraints before dispatch.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import apiClient from '../services/apiClient';
import {
  getAdminStats,
  getAdminUsers,
  getAdminScans,
  getAdminAnalytics,
  getAdminLocations,
} from '../services/admin';

describe('Admin API Service (Frontend)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('getAdminStats', () => {
    it('calls /api/admin/stats and unboxes data', async () => {
      const mockStats = {
        totalUsers: 15,
        totalScans: 42,
        highRiskScans: 8,
        scansLast24h: 3,
        byType: { url: 20, sms: 10, email: 7, upi: 5 },
        byRisk: {
          'Low Risk Indicators': 22,
          'Suspicious': 12,
          'High Risk Indicators': 8,
        },
      };

      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
        data: { success: true, data: mockStats },
      });

      const result = await getAdminStats();
      expect(apiClient.get).toHaveBeenCalledWith('/api/admin/stats');
      expect(result).toEqual(mockStats);
    });

    it('handles database outage (HTTP 503) and sets isDbUnavailable', async () => {
      vi.spyOn(apiClient, 'get').mockRejectedValueOnce({
        response: {
          status: 503,
          data: { success: false, error: 'Database is unavailable. Please try again shortly.' },
        },
      });

      await expect(getAdminStats()).rejects.toMatchObject({
        status: 503,
        isDbUnavailable: true,
        message: 'Database is unavailable. Please try again shortly.',
      });
    });
  });

  describe('getAdminUsers', () => {
    it('builds query string correctly with page, limit, search, role', async () => {
      const mockResponse = {
        success: true,
        data: [
          { id: 1, name: 'Alice', email: 'alice@test.local', role: 'admin', createdAt: '2026-10-10', scanCount: 5 },
        ],
        pagination: { page: 2, limit: 10, total: 15, totalPages: 2 },
      };

      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: mockResponse });

      const result = await getAdminUsers({
        page: 2,
        limit: 10,
        search: 'alice',
        role: 'admin',
      });

      expect(apiClient.get).toHaveBeenCalledWith('/api/admin/users?page=2&limit=10&search=alice&role=admin');
      expect(result).toEqual(mockResponse);
    });

    it('omits empty search and invalid roles from query string', async () => {
      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
        data: { success: true, data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } },
      });

      await getAdminUsers({
        page: 1,
        limit: 20,
        search: '   ',
        role: 'invalid_role',
      });

      expect(apiClient.get).toHaveBeenCalledWith('/api/admin/users?page=1&limit=20');
    });

    it('flags 403 Forbidden errors for non-admin accounts', async () => {
      vi.spyOn(apiClient, 'get').mockRejectedValueOnce({
        response: {
          status: 403,
          data: { success: false, error: 'Administrator access required.' },
        },
      });

      await expect(getAdminUsers()).rejects.toMatchObject({
        status: 403,
        isForbidden: true,
        message: 'Administrator access required.',
      });
    });
  });

  describe('getAdminScans', () => {
    it('passes scanType, riskCategory and userId filters correctly', async () => {
      const mockScansResponse = {
        success: true,
        data: [
          {
            id: 101,
            userId: null,
            userName: null,
            userEmail: null,
            scanType: 'url',
            inputSummary: 'url:phishing.test',
            riskScore: 85,
            riskCategory: 'High Risk Indicators',
            indicators: [{ id: 'non-https', label: 'Non-HTTPS', weight: 10 }],
            createdAt: '2026-11-09T10:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };

      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: mockScansResponse });

      const result = await getAdminScans({
        page: 1,
        limit: 20,
        scanType: 'url',
        riskCategory: 'High Risk Indicators',
        userId: 1,
      });

      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/admin/scans?page=1&limit=20&scanType=url&riskCategory=High+Risk+Indicators&userId=1'
      );
      expect(result.data[0].userId).toBeNull();
      expect(Array.isArray(result.data[0].indicators)).toBe(true);
    });

    it('includes period parameter (24h, 7d, 30d) in query string when specified', async () => {
      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
        data: { success: true, data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } },
      });

      await getAdminScans({ period: '24h' });
      expect(apiClient.get).toHaveBeenCalledWith('/api/admin/scans?page=1&limit=20&period=24h');
    });
  });

  describe('getAdminAnalytics', () => {
    it('calls /api/admin/analytics with requested days', async () => {
      const mockAnalytics = {
        days: 90,
        totalScans: 50,
        highRiskCount: 12,
        dailyTrends: [{ date: '2026-11-01', scanCount: 5, highRiskCount: 1 }],
        avgRiskByType: [{ scanType: 'url', avgRiskScore: 45, totalScans: 20 }],
      };

      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
        data: { success: true, data: mockAnalytics },
      });

      const result = await getAdminAnalytics({ days: 90 });
      expect(apiClient.get).toHaveBeenCalledWith('/api/admin/analytics?days=90');
      expect(result).toEqual(mockAnalytics);
    });
  });

  describe('getAdminLocations', () => {
    it('calls /api/admin/locations with formatted query parameters', async () => {
      const mockLocationsResponse = {
        success: true,
        data: [
          {
            id: 1,
            scanId: 10,
            source: 'GPS',
            latitude: 28.6139,
            longitude: 77.2090,
            accuracyMeters: 15,
            city: 'New Delhi',
            country: 'India',
            riskScore: 85,
            riskCategory: 'High Risk Indicators',
          },
        ],
        stats: { total: 1, gpsCount: 1, geoIpCount: 0, highRiskCount: 1 },
        pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
      };

      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
        data: mockLocationsResponse,
      });

      const result = await getAdminLocations({
        page: 1,
        limit: 50,
        source: 'GPS',
        riskCategory: 'High Risk Indicators',
        period: '24h',
      });

      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/admin/locations?page=1&limit=50&source=GPS&riskCategory=High+Risk+Indicators&period=24h'
      );
      expect(result).toEqual(mockLocationsResponse);
    });
  });
});

