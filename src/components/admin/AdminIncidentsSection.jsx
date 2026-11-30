/**
 * CyberShield — Admin Reported Fraud Locations & Incident Reports Section
 *
 * Strictly separated from verified GPS Scan Locations (`AdminLocationsSection`).
 * Visualizes user-reported fraud locations & incident reports submitted inside
 * Fraud Incident Reports, with clear verification disclaimers:
 *   "Reported by user — not independently verified"
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  FileWarning,
  MapPin,
  Filter,
  RefreshCw,
  AlertTriangle,
  Link as LinkIcon,
  Calendar,
  Crosshair,
  ChevronLeft,
  ChevronRight,
  X,
  Compass,
} from 'lucide-react';
import { useAdminTheme } from './AdminThemeContext';
import { AdminCard, AdminStatCard } from './AdminCommon';
import { getAdminIncidents } from '../../services/admin';
import { FRAUD_CATEGORIES } from '../../services/api';
import { MAP_PROVIDERS } from './mapProviders';

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function createIncidentMarkerIcon(isHighRisk) {
  const fill = isHighRisk ? '#f43f5e' : '#f59e0b';
  const html = `
    <div style="position: relative; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
      <div style="width: 20px; height: 20px; border-radius: 6px; transform: rotate(45deg); background: ${fill}; border: 2px solid #fff; box-shadow: 0 0 8px rgba(0,0,0,0.55); display: flex; align-items: center; justify-content: center;">
        <span style="transform: rotate(-45deg); color: white; font-size: 11px; font-weight: 800;">!</span>
      </div>
    </div>
  `;
  return L.divIcon({
    html,
    className: 'custom-incident-marker',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -16],
  });
}

export default function AdminIncidentsSection() {
  const { isDark, textPrimary, textMuted, border, bgCard } = useAdminTheme();

  // Filter state
  const [cityFilter, setCityFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [scanTypeFilter, setScanTypeFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const limit = 25;

  // Data state
  const [incidents, setIncidents] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    mappedCount: 0,
    unverifiedCount: 0,
    linkedScanCount: 0,
    highRiskLinkedCount: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Map refs
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const baseLayerGroupRef = useRef(null);
  const markersLayerRef = useRef(null);
  const markersMapRef = useRef(new Map());

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminIncidents({
        page,
        limit,
        city: cityFilter || undefined,
        state: stateFilter || undefined,
        fraudCategory: categoryFilter || undefined,
        scanType: scanTypeFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setIncidents(res.data || []);
      if (res.stats) setStats(res.stats);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      setError(err.message || 'Failed to load fraud incident reports.');
    } finally {
      setLoading(false);
    }
  }, [page, cityFilter, stateFilter, categoryFilter, scanTypeFilter, startDate, endDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Initialize Leaflet map for approximate Reported Fraud Locations
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    if (container._leaflet_id && !mapInstanceRef.current) {
      delete container._leaflet_id;
    }

    if (!mapInstanceRef.current) {
      const map = L.map(container, {
        center: [20.5937, 78.9629],
        zoom: 4,
      });

      const baseGroup = L.layerGroup().addTo(map);
      const markersLayer = L.layerGroup().addTo(map);
      baseLayerGroupRef.current = baseGroup;
      markersLayerRef.current = markersLayer;
      mapInstanceRef.current = map;

      setTimeout(() => mapInstanceRef.current?.invalidateSize(), 150);
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        baseLayerGroupRef.current = null;
        markersLayerRef.current = null;
      }
      if (container && container._leaflet_id) {
        delete container._leaflet_id;
      }
    };
  }, []);

  // Update tiles on theme change
  useEffect(() => {
    if (!baseLayerGroupRef.current) return;
    baseLayerGroupRef.current.clearLayers();
    const cfg = MAP_PROVIDERS.street;
    cfg.layers.forEach((layerCfg) => {
      L.tileLayer(layerCfg.url, {
        ...layerCfg.options,
        className: isDark ? 'osm-tile-dark' : 'osm-tile-light',
      }).addTo(baseLayerGroupRef.current);
    });
  }, [isDark]);

  // Plot Reported Fraud Location markers (distinct diamond icons)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();
    markersMapRef.current.clear();

    const coords = [];
    incidents.forEach((inc) => {
      if (
        inc.approxLatitude != null &&
        inc.approxLongitude != null &&
        Number.isFinite(Number(inc.approxLatitude)) &&
        Number.isFinite(Number(inc.approxLongitude))
      ) {
        const lat = Number(inc.approxLatitude);
        const lng = Number(inc.approxLongitude);
        const isHighRisk = (inc.linkedScan?.riskScore ?? 0) >= 60;
        const marker = L.marker([lat, lng], {
          icon: createIncidentMarkerIcon(isHighRisk),
        });

        const place = escapeHtml(
          [inc.incidentCity, inc.incidentState, inc.incidentCountry].filter(Boolean).join(', ') || 'Unspecified'
        );
        const popupHtml = `
          <div style="font-family: inherit; min-width: 210px; color: #0f172a;">
            <div style="font-size: 10px; font-weight: 700; color: #b45309; text-transform: uppercase;">
              Reported Fraud Location (Unverified)
            </div>
            <div style="font-weight: 700; font-size: 13px; margin: 4px 0;">
              ${escapeHtml(inc.fraudCategory)}
            </div>
            <div style="font-size: 11px; color: #475569;">Location: ${place}</div>
            <div style="font-size: 11px; color: #475569;">Date: ${escapeHtml(String(inc.incidentDate).slice(0, 10))}</div>
            <div style="font-size: 11px; margin-top: 6px; padding-top: 6px; border-top: 1px solid #e2e8f0;">
              Reporter: ${escapeHtml(inc.userName || 'Registered User')}
            </div>
          </div>
        `;
        marker.bindPopup(popupHtml);
        marker.addTo(markersLayer);
        markersMapRef.current.set(inc.id, marker);
        coords.push([lat, lng]);
      }
    });

    if (coords.length > 0) {
      map.fitBounds(L.latLngBounds(coords), { padding: [40, 40], maxZoom: 10 });
    }
  }, [incidents]);

  function handleLocateIncident(inc) {
    if (!mapInstanceRef.current || inc.approxLatitude == null || inc.approxLongitude == null) return;
    mapInstanceRef.current.flyTo([Number(inc.approxLatitude), Number(inc.approxLongitude)], 11, {
      duration: 1.0,
    });
    const m = markersMapRef.current.get(inc.id);
    if (m) m.openPopup();
  }

  function clearFilters() {
    setCityFilter('');
    setStateFilter('');
    setCategoryFilter('');
    setScanTypeFilter('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  }

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div
        className={`rounded-xl border p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${bgCard} ${border}`}
      >
        <div className="flex items-start gap-4">
          <div
            className={`rounded-lg p-3 shrink-0 ${
              isDark ? 'bg-[#2C2214] text-[#E6B87A]' : 'bg-[#FDF6EC] text-[#9A5B13]'
            }`}
          >
            <FileWarning size={24} />
          </div>
          <div>
            <span
              className={`text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-md border ${
                isDark
                  ? 'bg-[#2C2214] text-[#E6B87A] border-[#543E1F]'
                  : 'bg-[#FDF6EC] text-[#9A5B13] border-[#EED7B4]'
              }`}
            >
              Reported Fraud Locations · Separate Dataset
            </span>
            <h3 className={`text-lg font-bold mt-1.5 ${textPrimary}`}>
              User-Submitted Fraud Incident Reports
            </h3>
            <p className={`text-xs mt-1 max-w-2xl ${textMuted}`}>
              Displays optional user-submitted fraud incident locations separately from verified browser GPS Scan Locations. All entries retain the status{' '}
              <strong className={textPrimary}>&ldquo;Reported by user — not independently verified&rdquo;</strong>.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchData}
          disabled={loading}
          className={`p-2 rounded-md border transition shrink-0 cursor-pointer ${
            isDark
              ? 'border-[#2A2E35] bg-[#17191E] text-[#CBD5E1] hover:text-[#F1F3F5] hover:bg-[#23272F]'
              : 'border-[#E2E4E9] bg-[#FAF9F6] text-[#4A5568] hover:bg-[#F3F2EE]'
          }`}
          title="Refresh fraud reports"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStatCard
          label="Total Incident Reports"
          value={Number(stats.total ?? 0).toLocaleString()}
          icon={FileWarning}
          colorScheme="amber"
          sublabel="All user fraud reports"
          loading={loading}
        />
        <AdminStatCard
          label="Unverified Reports"
          value={Number(stats.unverifiedCount ?? 0).toLocaleString()}
          icon={AlertTriangle}
          colorScheme="rose"
          sublabel="Reported by users"
          loading={loading}
        />
        <AdminStatCard
          label="Linked to Scans"
          value={Number(stats.linkedScanCount ?? 0).toLocaleString()}
          icon={LinkIcon}
          colorScheme="cyan"
          sublabel="Attached to scan record"
          loading={loading}
        />
        <AdminStatCard
          label="Approx. Mapped Markers"
          value={Number(stats.mappedCount ?? 0).toLocaleString()}
          icon={MapPin}
          colorScheme="blue"
          sublabel="With optional coordinates"
          loading={loading}
        />
      </div>

      {/* Filters */}
      <div className={`rounded-xl border p-4 space-y-3 ${bgCard} ${border}`}>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Filter size={13} className={textMuted} />
          <span className={textPrimary}>Filter Reported Fraud Incidents</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            value={cityFilter}
            onChange={(e) => { setCityFilter(e.target.value); setPage(1); }}
            placeholder="City (e.g., Mumbai)"
            aria-label="Filter incidents by city"
            className={`rounded-md border px-3 py-1.5 text-xs focus:outline-none focus:ring-1 ${
              isDark
                ? 'bg-[#141619] border-[#2A2E35] text-[#F1F3F5] focus:ring-[#84B8A5]'
                : 'bg-[#FAF9F6] border-[#CBD0D8] text-[#1A202C] focus:ring-[#1F5E4B]'
            }`}
          />
          <input
            type="text"
            value={stateFilter}
            onChange={(e) => { setStateFilter(e.target.value); setPage(1); }}
            placeholder="State (e.g., Delhi)"
            aria-label="Filter incidents by state"
            className={`rounded-md border px-3 py-1.5 text-xs focus:outline-none focus:ring-1 ${
              isDark
                ? 'bg-[#141619] border-[#2A2E35] text-[#F1F3F5] focus:ring-[#84B8A5]'
                : 'bg-[#FAF9F6] border-[#CBD0D8] text-[#1A202C] focus:ring-[#1F5E4B]'
            }`}
          />
          <select
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
            aria-label="Filter by fraud category"
            className={`rounded-md border px-3 py-1.5 text-xs focus:outline-none focus:ring-1 ${
              isDark
                ? 'bg-[#141619] border-[#2A2E35] text-[#F1F3F5] focus:ring-[#84B8A5]'
                : 'bg-[#FAF9F6] border-[#CBD0D8] text-[#1A202C] focus:ring-[#1F5E4B]'
            }`}
          >
            <option value="">All Fraud Categories</option>
            {FRAUD_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={scanTypeFilter}
            onChange={(e) => { setScanTypeFilter(e.target.value); setPage(1); }}
            aria-label="Filter by linked scanner type"
            className={`rounded-md border px-3 py-1.5 text-xs focus:outline-none focus:ring-1 ${
              isDark
                ? 'bg-[#141619] border-[#2A2E35] text-[#F1F3F5] focus:ring-[#84B8A5]'
                : 'bg-[#FAF9F6] border-[#CBD0D8] text-[#1A202C] focus:ring-[#1F5E4B]'
            }`}
          >
            <option value="">All Scan Vectors</option>
            <option value="url">URL</option>
            <option value="sms">SMS</option>
            <option value="email">Email</option>
            <option value="upi">UPI</option>
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
            aria-label="Incident start date"
            className={`rounded-md border px-3 py-1.5 text-xs focus:outline-none focus:ring-1 ${
              isDark
                ? 'bg-[#141619] border-[#2A2E35] text-[#F1F3F5] focus:ring-[#84B8A5]'
                : 'bg-[#FAF9F6] border-[#CBD0D8] text-[#1A202C] focus:ring-[#1F5E4B]'
            }`}
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
            aria-label="Incident end date"
            className={`rounded-md border px-3 py-1.5 text-xs focus:outline-none focus:ring-1 ${
              isDark
                ? 'bg-[#141619] border-[#2A2E35] text-[#F1F3F5] focus:ring-[#84B8A5]'
                : 'bg-[#FAF9F6] border-[#CBD0D8] text-[#1A202C] focus:ring-[#1F5E4B]'
            }`}
          />
        </div>
        {(cityFilter || stateFilter || categoryFilter || scanTypeFilter || startDate || endDate) && (
          <button
            type="button"
            onClick={clearFilters}
            className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
              isDark ? 'text-[#84B8A5] hover:text-[#A3CCBD]' : 'text-[#1F5E4B] hover:text-[#17493A]'
            }`}
          >
            <X size={12} /> Clear Filters
          </button>
        )}
      </div>

      {/* Reported Fraud Map (Approximate Optional Markers) */}
      <AdminCard
        title="Reported Fraud Locations Map (Unverified User Submissions)"
        subtitle="Diamond markers show optional approximate coordinates submitted inside Fraud Incident Reports — strictly separate from Scan Locations"
        icon={Compass}
      >
        <div
          ref={mapContainerRef}
          className={`h-72 w-full rounded-lg overflow-hidden border ${border} relative z-0`}
        />
      </AdminCard>

      {/* Incidents Table */}
      <AdminCard
        title="Reported Fraud Incident Log"
        subtitle={`${pagination.total} incident report(s) matching current filters`}
      >
        {error ? (
          <div
            className={`rounded-lg border p-4 text-xs ${
              isDark
                ? 'border-[#6E2D2D] bg-[#2D1A1A] text-[#E88B8B]'
                : 'border-[#EFC5C5] bg-[#FDF2F2] text-[#A62626]'
            }`}
          >
            {error}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className={`border-b ${border} text-left uppercase tracking-wider ${textMuted}`}>
                  <th className="py-3 px-3">Reporter</th>
                  <th className="py-3 px-3">Fraud Category</th>
                  <th className="py-3 px-3">Reported Fraud Location</th>
                  <th className="py-3 px-3">Incident Date</th>
                  <th className="py-3 px-3">Verification</th>
                  <th className="py-3 px-3">Linked Scan</th>
                  <th className="py-3 px-3 text-right">Map</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className={`py-8 text-center ${textMuted}`}>
                      Loading incident reports…
                    </td>
                  </tr>
                ) : incidents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className={`py-8 text-center ${textMuted}`}>
                      No reported fraud incidents match your filter criteria.
                    </td>
                  </tr>
                ) : (
                  incidents.map((inc) => (
                    <tr key={inc.id} className={`border-b ${border} last:border-0`}>
                      <td className="py-3 px-3">
                        <p className={`font-semibold ${textPrimary}`}>{inc.userName || 'User'}</p>
                        <p className={`text-[10px] ${textMuted}`}>{inc.userEmail || '—'}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className={`font-semibold ${textPrimary}`}>{inc.fraudCategory}</p>
                        <p className={`text-[11px] line-clamp-2 max-w-xs ${textMuted}`}>
                          {inc.description}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <span className={textPrimary}>
                          {[inc.incidentCity, inc.incidentState, inc.incidentCountry]
                            .filter(Boolean)
                            .join(', ') || 'Unspecified'}
                        </span>
                        {inc.approxLatitude != null && (
                          <div className={`font-mono text-[10px] ${textMuted}`}>
                            {Number(inc.approxLatitude).toFixed(3)}, {Number(inc.approxLongitude).toFixed(3)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={11} className={textMuted} />
                          {inc.incidentDate ? String(inc.incidentDate).slice(0, 10) : '—'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                            isDark
                              ? 'border-[#543E1F] bg-[#2C2214] text-[#E6B87A]'
                              : 'border-[#EED7B4] bg-[#FDF6EC] text-[#9A5B13]'
                          }`}
                        >
                          {inc.verificationLabel}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        {inc.linkedScan ? (
                          <div>
                            <span
                              className={`font-mono font-medium ${
                                isDark ? 'text-[#84B8A5]' : 'text-[#1F5E4B]'
                              }`}
                            >
                              #{inc.linkedScan.id} · {inc.linkedScan.scanType?.toUpperCase()}
                            </span>
                            <div className={`text-[10px] ${textMuted}`}>
                              Score {inc.linkedScan.riskScore}/100
                            </div>
                          </div>
                        ) : (
                          <span className={textMuted}>None</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {inc.approxLatitude != null ? (
                          <button
                            type="button"
                            onClick={() => handleLocateIncident(inc)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                              isDark
                                ? 'border-[#2A2E35] bg-[#17191E] text-[#84B8A5] hover:border-[#84B8A5]/50'
                                : 'border-[#CBD0D8] bg-[#FAF9F6] text-[#1F5E4B] hover:bg-[#ECF4F1] hover:border-[#C5DDD5]'
                            }`}
                          >
                            <Crosshair size={12} /> Pin
                          </button>
                        ) : (
                          <span className={textMuted}>No pin</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className={`mt-4 pt-4 border-t ${border} flex items-center justify-between text-xs ${textMuted}`}>
            <span>
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={`p-1.5 rounded-md border transition disabled:opacity-40 cursor-pointer ${
                  isDark
                    ? 'border-[#2A2E35] bg-[#17191E] text-[#CBD5E1] hover:bg-[#23272F]'
                    : 'border-[#E2E4E9] bg-white text-[#4A5568] hover:bg-[#F3F2EE]'
                }`}
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className={`p-1.5 rounded-md border transition disabled:opacity-40 cursor-pointer ${
                  isDark
                    ? 'border-[#2A2E35] bg-[#17191E] text-[#CBD5E1] hover:bg-[#23272F]'
                    : 'border-[#E2E4E9] bg-white text-[#4A5568] hover:bg-[#F3F2EE]'
                }`}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </AdminCard>
    </div>
  );
}

