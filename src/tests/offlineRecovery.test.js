/**
 * CyberShield Phase 5.8 — Backend Offline & Recovery Test Suite (Vitest)
 *
 * Simulates and verifies the complete lifecycle of backend offline detection,
 * UI recovery state transitions, retry mechanisms, and session restoration.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import apiClient from '../services/apiClient';
import { getMe } from '../services/auth';
import { checkHealth, saveScanResult } from '../services/api';

describe('Backend Offline & Recovery Lifecycle', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Backend Offline Detection', () => {
    it('getMe normalises network timeout / connection refused into isNetworkError = true and status = 0', async () => {
      // Simulate connection refused (backend process down)
      vi.spyOn(apiClient, 'get').mockRejectedValueOnce({
        request: {}, // Axios request made but no response received
      });

      await expect(getMe()).rejects.toMatchObject({
        isNetworkError: true,
        status: 0,
        message: expect.stringContaining('Backend is unreachable'),
      });
    });

    it('checkHealth flags backend server unreachable when process is stopped', async () => {
      vi.spyOn(apiClient, 'get').mockRejectedValueOnce({
        request: {},
      });

      await expect(checkHealth()).rejects.toMatchObject({
        message: expect.stringContaining('Backend server is unreachable'),
      });
    });

    it('saveScanResult gracefully rejects with clear error when backend is offline during submission', async () => {
      vi.spyOn(apiClient, 'post').mockRejectedValueOnce({
        request: {},
      });

      await expect(
        saveScanResult({
          scanType: 'url',
          riskScore: 70,
          riskCategory: 'High Risk Indicators',
          indicators: [],
          inputSummary: 'https://test-offline.com',
        })
      ).rejects.toMatchObject({
        message: expect.stringContaining('Backend server is unreachable'),
      });
    });
  });

  describe('2. State Machine: Offline Detection -> Recovery State -> Session Restoration', () => {
    it('simulates full transition: online -> backend offline -> recovery screen -> retry -> restored', async () => {
      const mockAdminUser = {
        id: 87,
        name: 'Admin Test User',
        email: 'test_admin@cybershield.local',
        role: 'admin',
      };

      // Phase 1: Initially Online
      let authState = { user: mockAdminUser, loading: false, serverOffline: false };
      expect(authState.serverOffline).toBe(false);
      expect(authState.user.role).toBe('admin');

      // Phase 2: Backend Process Dies (Simulated crash / stop)
      vi.spyOn(apiClient, 'get').mockRejectedValueOnce({
        request: {}, // Connection refused
      });

      try {
        await getMe();
      } catch (err) {
        if (err.isNetworkError || !err.status) {
          authState = { user: null, loading: false, serverOffline: true };
        }
      }

      // Verification: UI enters BackendOfflineScreen state
      expect(authState.serverOffline).toBe(true);
      expect(authState.user).toBeNull();

      // Phase 3: Backend Restarts & User clicks "Retry Connection"
      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
        data: { success: true, data: mockAdminUser },
      });

      // Simulated onRetry / checkSession handler
      try {
        const restoredUser = await getMe();
        authState = { user: restoredUser, loading: false, serverOffline: false };
      } catch {
        // Not reached on successful recovery
      }

      // Verification: Session and Dashboard successfully recovered
      expect(authState.serverOffline).toBe(false);
      expect(authState.user).toEqual(mockAdminUser);
      expect(authState.user.role).toBe('admin');
    });
  });
});
