/**
 * CyberShield Phase 5.4 — Production Admin Dashboard
 *
 * Replaces the initial layout mockup with the full administrative dashboard:
 *  - 6 Functional Sections:
 *      1. Overview Dashboard (Real Stats, KPI cards, Recharts breakdown)
 *      2. Users Management (Search, Role filter, Pagination, safe fields only)
 *      3. Scan History (Preserves user_id = NULL, Type & Risk filters, Indicators drawer)
 *      4. Analytics (7, 30, 90 days date filters, daily trends, avg risk by vector)
 *      5. Scan Locations (Future Feature Preview for Phase 5.5)
 *      6. Settings (Dark/Light toggle, admin profile, dashboard preferences, sign out)
 *  - Full Dark & Light theme engine
 *  - Responsive collapsible sidebar + mobile drawer
 *  - Reusable components, loading skeletons, error states with retry
 */

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminThemeProvider, useAdminTheme } from '../components/admin/AdminThemeContext';
import AdminSidebar from '../components/admin/AdminSidebar';
import AdminTopNav from '../components/admin/AdminTopNav';

import AdminOverviewSection from '../components/admin/AdminOverviewSection';
import AdminUsersSection from '../components/admin/AdminUsersSection';
import AdminScansSection from '../components/admin/AdminScansSection';
import AdminAnalyticsSection from '../components/admin/AdminAnalyticsSection';
import AdminLocationsSection from '../components/admin/AdminLocationsSection';
import AdminIncidentsSection from '../components/admin/AdminIncidentsSection';
import AdminSettingsSection from '../components/admin/AdminSettingsSection';

class AdminErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[Admin Panel Error Boundary caught]:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center my-6">
          <h3 className="text-base font-bold text-rose-300 mb-2">Section Failed to Render</h3>
          <p className="text-xs text-slate-300 max-w-md mx-auto mb-4">
            {this.state.error?.message || 'An unexpected rendering error occurred in this dashboard section.'}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, error: null })}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition cursor-pointer"
          >
            Retry Loading Section
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function AdminDashboardInner() {
  const { bgRoot } = useAdminTheme();
  const [searchParams, setSearchParams] = useSearchParams();

  // Active section tab: 'overview' | 'users' | 'scans' | 'analytics' | 'locations' | 'settings'
  const tabFromUrl = searchParams.get('tab') || 'overview';
  const [activeTab, setActiveTab] = useState(tabFromUrl);

  // Synchronize state when URL parameter changes (e.g. browser back/forward)
  useEffect(() => {
    const currentUrlTab = searchParams.get('tab') || 'overview';
    if (currentUrlTab !== activeTab) {
      setActiveTab(currentUrlTab);
    }
  }, [searchParams, activeTab]);

  // Sidebar controls
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // Global refresh key to force re-fetch in active section
  const [refreshKey, setRefreshKey] = useState(0);

  // Sync tab and optional filters with URL search parameters
  function handleSelectTab(tabId, extraParams = {}) {
    setActiveTab(tabId);
    const newParams = { tab: tabId, ...extraParams };
    // Clean out empty/null values
    Object.keys(newParams).forEach((key) => {
      if (newParams[key] === undefined || newParams[key] === null || newParams[key] === '') {
        delete newParams[key];
      }
    });
    setSearchParams(newParams, { replace: true });
  }

  function handleTriggerRefresh() {
    setRefreshKey((prev) => prev + 1);
  }

  return (
    <div className={`min-h-screen ${bgRoot} flex font-sans transition-colors duration-200 antialiased`}>
      {/* Collapsible Sidebar */}
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        sidebarOpen={sidebarOpen}
        onCloseSidebar={() => setSidebarOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <AdminTopNav
          activeTab={activeTab}
          onOpenSidebar={() => setSidebarOpen(true)}
          onRefresh={handleTriggerRefresh}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <AdminErrorBoundary key={activeTab}>
            {activeTab === 'overview' && (
              <AdminOverviewSection key={refreshKey} onNavigateTab={handleSelectTab} />
            )}
            {activeTab === 'users' && (
              <AdminUsersSection
                key={refreshKey}
                searchParams={searchParams}
                setSearchParams={setSearchParams}
              />
            )}
            {activeTab === 'scans' && (
              <AdminScansSection
                key={refreshKey}
                searchParams={searchParams}
                setSearchParams={setSearchParams}
              />
            )}
            {activeTab === 'analytics' && <AdminAnalyticsSection key={refreshKey} />}
            {activeTab === 'locations' && <AdminLocationsSection key={refreshKey} />}
            {activeTab === 'incidents' && <AdminIncidentsSection key={refreshKey} />}
            {activeTab === 'settings' && <AdminSettingsSection />}
          </AdminErrorBoundary>
        </main>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  return (
    <AdminThemeProvider>
      <AdminErrorBoundary>
        <AdminDashboardInner />
      </AdminErrorBoundary>
    </AdminThemeProvider>
  );
}
