/**
 * CyberShield Phase 4 — AdminRoute
 *
 * Wraps routes that require role === 'admin'.
 * - Not logged in  → redirect to /login
 * - Logged in, not admin → redirect to /dashboard
 * - Admin → render children
 *
 * Usage:
 *   <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
 */

import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Activity, RefreshCw } from 'lucide-react';

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#E2E4E9] border-t-[#1F5E4B]" />
        <p className="text-sm text-[#4A5568]">Verifying access…</p>
      </div>
    </div>
  );
}

function BackendOfflineScreen({ onRetry }) {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1A202C] flex flex-col items-center justify-center p-6 font-sans">
      <div className="max-w-md w-full rounded-xl border border-[#EED7B4] bg-white p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-[#EED7B4] bg-[#FDF6EC] text-[#9A5B13]">
          <Activity size={24} />
        </div>
        <h2 className="text-lg font-bold text-[#1A202C] mb-2">Backend API Unavailable</h2>
        <p className="text-xs text-[#4A5568] mb-6 leading-relaxed">
          The CyberShield backend API server (port 5000) is currently offline or unreachable. Please verify that the backend process is running and click Retry.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#1F5E4B] hover:bg-[#17493A] text-white transition-colors cursor-pointer"
          >
            <RefreshCw size={13} />
            Retry Connection
          </button>
          <Link
            to="/"
            className="px-4 py-2.5 rounded-lg text-xs font-semibold border border-[#CBD0D8] bg-[#FAF9F6] hover:bg-[#F3F2EE] text-[#1A202C] transition-colors"
          >
            Return to Home
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AdminRoute({ children }) {
  const { user, loading, serverOffline, checkSession } = useAuth();

  if (loading) return <LoadingScreen />;
  if (serverOffline && !user) {
    return <BackendOfflineScreen onRetry={checkSession} />;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return children;
}
