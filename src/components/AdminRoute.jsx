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
    <div className="min-h-screen bg-[#080d18] flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-800 border-t-rose-400" />
        <p className="text-sm text-slate-400 animate-pulse">Verifying access…</p>
      </div>
    </div>
  );
}

function BackendOfflineScreen({ onRetry }) {
  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100 flex flex-col items-center justify-center p-6 font-sans">
      <div className="max-w-md w-full rounded-2xl border border-amber-500/30 bg-[#0f172a] p-8 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
          <Activity size={28} />
        </div>
        <h2 className="text-lg font-bold text-white mb-2">Backend API Unavailable</h2>
        <p className="text-xs text-slate-400 mb-6 leading-relaxed">
          The CyberShield backend API server (port 5000) is currently offline or unreachable. Please verify that the backend process is running and click Retry.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white transition cursor-pointer"
          >
            <RefreshCw size={13} />
            Retry Connection
          </button>
          <Link
            to="/"
            className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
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
