/**
 * CyberShield Phase 5.5 — Interactive Threat Origin & Geospatial Telemetry
 *
 * Full production implementation of the Admin Geospatial Section:
 *  - Interactive Leaflet Map with consistent English-labeled multi-layer switcher
 *  - 3 Selectable Map Layers:
 *      1. Street Map: Roads, boundaries, cities with consistent English cartography
 *      2. Satellite Map: Sub-meter high-resolution real aerial photography
 *      3. Hybrid Map: True satellite imagery + English roads & boundary overlays
 *  - Zero API key required out of the box (Esri ArcGIS Online Services)
 *  - Optional Mapbox integration via VITE_MAPBOX_ACCESS_TOKEN
 *  - Custom animated SVG/HTML divIcon markers color-coded by threat risk:
 *      * High Risk (>= 60): Rose / Red pulsing marker
 *      * Suspicious (30-59): Amber pulsing marker
 *      * Low Risk (0-29): Emerald glowing marker
 *  - Rich interactive marker popups with threat vector, precision, and telemetry
 *  - 4 Key Telemetry Metric Cards (Total, GPS Precision, Geo-IP, High-Risk)
 *  - Multi-parameter filter toolbar (Source, Risk Category, Timeframe)
 *  - Telemetry logs table with 1-click "Locate on Map" camera fly-to action
 *  - Zero data fabrication; strictly displays real consent-based telemetry
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Map as MapIcon,
  Compass,
  Navigation,
  Shield,
  Radio,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Filter,
  Eye,
  Layers,
  Search,
  ChevronLeft,
  ChevronRight,
  Globe,
  Satellite,
  Crosshair,
  Calendar,
  X,
} from 'lucide-react';
import { useAdminTheme } from './AdminThemeContext';
import { AdminCard, AdminStatCard } from './AdminCommon';
import { getAdminLocations } from '../../services/admin';
import { MAP_PROVIDERS } from './mapProviders';

// ── XSS Sanitizer for Leaflet Dynamic HTML (Phase 5.6) ─────────────────────

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ── Marker Icon Generator ──────────────────────────────────────────────────

function createCustomMarkerIcon(riskScore, source) {
  const isHighRisk = riskScore >= 60;
  const isSuspicious = riskScore >= 30 && riskScore < 60;

  const colorClass = isHighRisk
    ? '#f43f5e' // rose-500
    : isSuspicious
    ? '#f59e0b' // amber-500
    : '#10b981'; // emerald-500

  const pulseColor = isHighRisk
    ? 'rgba(244, 63, 94, 0.4)'
    : isSuspicious
    ? 'rgba(245, 158, 11, 0.4)'
    : 'rgba(16, 185, 129, 0.4)';

  const iconSvg =
    source === 'GPS'
      ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 19 21 12 17 5 21 12 2"/></svg>`
      : `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`;

  const html = `
    <div style="position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
      <div style="position: absolute; width: 28px; height: 28px; border-radius: 50%; background-color: ${pulseColor}; animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
      <div style="position: relative; width: 22px; height: 22px; border-radius: 50%; background: ${colorClass}; border: 2px solid white; box-shadow: 0 0 8px rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center;">
        ${iconSvg}
      </div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-leaflet-marker',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18],
  });
}

// ── Main Section Component ─────────────────────────────────────────────────

export default function AdminLocationsSection() {
  const { isDark, textPrimary, textMuted, border, bgCard, bgSecondary } = useAdminTheme();

  // Filter & pagination state
  const [sourceFilter, setSourceFilter] = useState(''); // '' | 'GPS' | 'GEO_IP'
  const [riskFilter, setRiskFilter] = useState(''); // '' | 'High Risk Indicators' | 'Suspicious' | 'Low Risk Indicators'
  const [scanTypeFilter, setScanTypeFilter] = useState(''); // '' | 'url' | 'sms' | 'email' | 'upi'
  const [cityFilter, setCityFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [periodFilter, setPeriodFilter] = useState(''); // '' | '24h' | '7d' | '30d'
  const [page, setPage] = useState(1);
  const limit = 50;

  // Data state
  const [locations, setLocations] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    gpsCount: 0,
    geoIpCount: 0,
    highRiskCount: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Map layer state
  const [mapLayer, setMapLayer] = useState('street'); // 'street' | 'satellite' | 'hybrid'
  const [tileWarning, setTileWarning] = useState(null);

  // Map refs
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const baseLayerGroupRef = useRef(null);
  const markersLayerRef = useRef(null);
  const markersMapRef = useRef(new Map());
  const resizeObserverRef = useRef(null);
  const handleResizeRef = useRef(null);

  // ── Fetch telemetry data ─────────────────────────────────────────────────

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminLocations({
        page,
        limit,
        source: sourceFilter || undefined,
        riskCategory: riskFilter || undefined,
        scanType: scanTypeFilter || undefined,
        city: cityFilter || undefined,
        state: stateFilter || undefined,
        startDate: startDateFilter || undefined,
        endDate: endDateFilter || undefined,
        period: periodFilter || undefined,
      });

      setLocations(res.data || []);
      if (res.stats) setStats(res.stats);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      setError(err.message || 'Failed to load scan locations.');
    } finally {
      setLoading(false);
    }
  }, [page, sourceFilter, riskFilter, scanTypeFilter, cityFilter, stateFilter, startDateFilter, endDateFilter, periodFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ── Initialize Leaflet Map Lifecycle ─────────────────────────────────────

  useEffect(() => {
    console.log('[Leaflet Diagnostic] AdminLocationsSection mounted at', new Date().toISOString());

    if (!mapContainerRef.current) {
      console.warn('[Leaflet Diagnostic] mapContainerRef is null during mount effect.');
      return;
    }

    const container = mapContainerRef.current;
    console.log('[Leaflet Diagnostic] Container dimensions on mount:', {
      exists: true,
      clientWidth: container.clientWidth,
      clientHeight: container.clientHeight,
      offsetWidth: container.offsetWidth,
      offsetHeight: container.offsetHeight,
    });

    // Guard against React StrictMode duplicate initialization
    if (container._leaflet_id && !mapInstanceRef.current) {
      console.log('[Leaflet Diagnostic] Clearing orphan _leaflet_id from previous StrictMode mount cycle.');
      delete container._leaflet_id;
    }

    if (!mapInstanceRef.current) {
      try {
        console.log('[Leaflet Diagnostic] Initializing Leaflet map instance...');
        const map = L.map(container, {
          center: [20.5937, 78.9629], // Geographic center of India
          zoom: 4,
          zoomControl: true,
          attributionControl: true,
        });

        // Dedicated LayerGroup for base tiles (Street / Satellite / Hybrid)
        const baseGroup = L.layerGroup().addTo(map);
        baseLayerGroupRef.current = baseGroup;

        // Dedicated LayerGroup for threat markers (persists across layer switches)
        const markersLayer = L.layerGroup().addTo(map);
        markersLayerRef.current = markersLayer;

        mapInstanceRef.current = map;
        console.log('[Leaflet Diagnostic] Leaflet map instance created successfully. Base groups attached.');

        // Initial invalidateSize calls to guarantee tile grid recalculation
        requestAnimationFrame(() => {
          if (mapInstanceRef.current) {
            mapInstanceRef.current.invalidateSize();
            console.log('[Leaflet Diagnostic] rAF invalidateSize called. Map size:', mapInstanceRef.current.getSize());
          }
        });

        const timer1 = setTimeout(() => {
          if (mapInstanceRef.current) {
            mapInstanceRef.current.invalidateSize();
            console.log('[Leaflet Diagnostic] 100ms invalidateSize called. Map size:', mapInstanceRef.current.getSize());
          }
        }, 100);

        const timer2 = setTimeout(() => {
          if (mapInstanceRef.current) {
            mapInstanceRef.current.invalidateSize();
            console.log('[Leaflet Diagnostic] 300ms invalidateSize called. Map size:', mapInstanceRef.current.getSize());
          }
        }, 300);

        // ResizeObserver to detect layout / sidebar / container dimensions changes
        const ro = new ResizeObserver((entries) => {
          if (mapInstanceRef.current) {
            const entry = entries[0];
            const w = entry?.contentRect?.width;
            const h = entry?.contentRect?.height;
            console.log(`[Leaflet Diagnostic] ResizeObserver detected resize: ${w}x${h}`);
            mapInstanceRef.current.invalidateSize();
          }
        });
        ro.observe(container);
        resizeObserverRef.current = ro;

        const onWinResize = () => {
          if (mapInstanceRef.current) {
            mapInstanceRef.current.invalidateSize();
            console.log('[Leaflet Diagnostic] Window resize handler triggered invalidateSize.');
          }
        };
        window.addEventListener('resize', onWinResize);
        handleResizeRef.current = onWinResize;
      } catch (initErr) {
        console.error('[Leaflet Diagnostic] Fatal error during Leaflet map initialization:', initErr);
      }
    } else {
      console.log('[Leaflet Diagnostic] Reusing existing map instance.');
      mapInstanceRef.current.invalidateSize();
    }

    return () => {
      console.log('[Leaflet Diagnostic] AdminLocationsSection unmounting at', new Date().toISOString());
      if (resizeObserverRef.current) {
        resizeObserverRef.current.disconnect();
        resizeObserverRef.current = null;
      }
      if (handleResizeRef.current) {
        window.removeEventListener('resize', handleResizeRef.current);
        handleResizeRef.current = null;
      }
      if (mapInstanceRef.current) {
        console.log('[Leaflet Diagnostic] Safely destroying Leaflet map instance.');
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

  // ── Sync Tile Layers on Layer Switch or Theme Change ─────────────────────

  useEffect(() => {
    if (!mapInstanceRef.current || !baseLayerGroupRef.current) {
      console.log('[Leaflet Diagnostic] Sync Tile Layers skipped: map or baseGroup not yet initialized.');
      return;
    }

    const baseGroup = baseLayerGroupRef.current;
    console.log(`[Leaflet Diagnostic] Applying map layer: "${mapLayer}" (theme: ${isDark ? 'dark' : 'light'})...`);

    baseGroup.clearLayers();
    setTileWarning(null);

    const config = MAP_PROVIDERS[mapLayer] || MAP_PROVIDERS.street;
    let fallbackActivated = false;
    let errorCount = 0;

    config.layers.forEach((cfg, idx) => {
      const isStreet = mapLayer === 'street';
      const className = isStreet && isDark ? 'osm-tile-dark' : 'osm-tile-light';

      console.log(`[Leaflet Diagnostic] Attaching tile layer [${idx}]: ${cfg.url.substring(0, 50)}... className="${className}"`);

      const layer = L.tileLayer(cfg.url, {
        ...cfg.options,
        className,
      });

      let loadedTiles = 0;
      layer.on('tileload', () => {
        loadedTiles++;
        if (loadedTiles === 1) {
          console.log(`[Leaflet Diagnostic] First tile loaded successfully for ${config.name} (${mapLayer}).`);
        }
      });

      layer.on('load', () => {
        console.log(`[Leaflet Diagnostic] All visible tiles loaded for ${config.name} (count: ${loadedTiles}).`);
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      });

      layer.on('tileerror', (e) => {
        errorCount++;
        console.warn(`[Leaflet Diagnostic] Tile error #${errorCount} for ${config.name} at z=${e.coords?.z}, x=${e.coords?.x}, y=${e.coords?.y}`);

        if (errorCount >= 4 && !fallbackActivated && config.fallback && mapLayer !== 'street') {
          fallbackActivated = true;
          console.warn(`[Leaflet Diagnostic] Exceeded error threshold (${errorCount}). Activating fallback to OpenStreetMap.`);
          setTileWarning(`${config.name} tiles were unreachable. Restored Street Map fallback.`);
          baseGroup.clearLayers();
          const fb = L.tileLayer(config.fallback.url, {
            ...config.fallback.options,
            className: isDark ? 'osm-tile-dark' : 'osm-tile-light',
          });
          fb.on('tileload', () => {
            console.log('[Leaflet Diagnostic] Fallback OpenStreetMap tile loaded successfully.');
          });
          fb.addTo(baseGroup);
        }
      });

      layer.addTo(baseGroup);
    });

    if (mapInstanceRef.current) {
      mapInstanceRef.current.invalidateSize();
    }
  }, [mapLayer, isDark]);

  // ── Render Markers on Map ────────────────────────────────────────────────

  useEffect(() => {
    if (!mapInstanceRef.current || !markersLayerRef.current) {
      console.log('[Leaflet Diagnostic] Render Markers skipped: map or markersLayer not yet initialized.');
      return;
    }

    const markersLayer = markersLayerRef.current;
    markersLayer.clearLayers();
    markersMapRef.current.clear();

    const validMarkers = locations.filter(
      (loc) => loc.latitude != null && loc.longitude != null && !isNaN(loc.latitude) && !isNaN(loc.longitude)
    );

    console.log(`[Leaflet Diagnostic] Rendering markers. Total locations: ${locations.length}, valid coordinates: ${validMarkers.length}`);

    if (validMarkers.length === 0) return;

    const latLngBounds = [];

    validMarkers.forEach((item) => {
      const lat = Number(item.latitude);
      const lng = Number(item.longitude);
      latLngBounds.push([lat, lng]);

      const markerIcon = createCustomMarkerIcon(item.riskScore, item.source);
      const marker = L.marker([lat, lng], { icon: markerIcon });

      const dateStr = item.capturedAt
        ? new Date(item.capturedAt).toLocaleString()
        : 'Unknown time';

      const riskBadgeColor =
        item.riskScore >= 60
          ? '#ef4444'
          : item.riskScore >= 30
          ? '#f59e0b'
          : '#10b981';

      const popupHtml = `
        <div style="font-family: inherit; font-size: 12px; color: ${isDark ? '#e2e8f0' : '#1e293b'}; min-width: 200px;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; padding-bottom: 6px; border-bottom: 1px solid ${isDark ? '#334155' : '#e2e8f0'};">
            <span style="font-weight: 700; text-transform: uppercase; font-size: 10px; background: ${isDark ? '#1e293b' : '#f1f5f9'}; padding: 2px 6px; border-radius: 4px;">
              ${escapeHtml(item.scanType)} SCAN #${escapeHtml(item.scanId)}
            </span>
            <span style="color: white; font-weight: 700; font-size: 10px; background: ${riskBadgeColor}; padding: 2px 6px; border-radius: 4px;">
              ${Number(item.riskScore)}/100
            </span>
          </div>
          <div style="margin-bottom: 4px;">
            <strong>Category:</strong> ${escapeHtml(item.riskCategory)}
          </div>
          <div style="margin-bottom: 4px;">
            <strong>Telemetry:</strong> ${item.source === 'GPS' ? '📍 GPS High Precision' : '🌐 Server Geo-IP Fallback'}
          </div>
          ${
            item.accuracyMeters != null
              ? `<div style="margin-bottom: 4px;"><strong>Accuracy:</strong> ±${Number(item.accuracyMeters)} meters</div>`
              : ''
          }
          ${
            item.city || item.country
              ? `<div style="margin-bottom: 4px;"><strong>Location:</strong> ${[escapeHtml(item.city), escapeHtml(item.region), escapeHtml(item.country)].filter(Boolean).join(', ')}</div>`
              : ''
          }
          <div style="margin-bottom: 6px;">
            <strong>Coordinates:</strong> ${Number.isFinite(lat) ? lat.toFixed(4) : '0.0000'}, ${Number.isFinite(lng) ? lng.toFixed(4) : '0.0000'}
          </div>
          ${
            item.inputSummary
              ? `<div style="margin-bottom: 6px; background: ${isDark ? '#0f172a' : '#f8fafc'}; padding: 4px 6px; border-radius: 4px; font-family: monospace; font-size: 11px; word-break: break-all;">${escapeHtml(item.inputSummary)}</div>`
              : ''
          }
          <div style="font-size: 10px; color: ${isDark ? '#94a3b8' : '#64748b'}; text-align: right;">
            ${escapeHtml(dateStr)}
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml, {
        className: isDark ? 'dark-leaflet-popup' : 'light-leaflet-popup',
      });

      marker.addTo(markersLayer);
      markersMapRef.current.set(item.id, marker);
    });

    if (latLngBounds.length > 0 && mapInstanceRef.current) {
      const map = mapInstanceRef.current;
      const size = map.getSize();

      const applyBounds = () => {
        if (!mapInstanceRef.current) return;
        const currentSize = mapInstanceRef.current.getSize();
        if (currentSize.x > 0 && currentSize.y > 0) {
          if (latLngBounds.length === 1) {
            console.log('[Leaflet Diagnostic] Single marker detected: setting view at center coords:', latLngBounds[0]);
            mapInstanceRef.current.setView(latLngBounds[0], 12);
          } else {
            console.log(`[Leaflet Diagnostic] Executing fitBounds for ${latLngBounds.length} markers.`);
            mapInstanceRef.current.fitBounds(latLngBounds, {
              padding: [40, 40],
              maxZoom: 13,
            });
          }
        } else {
          console.warn('[Leaflet Diagnostic] Map size is still 0x0 during applyBounds.');
        }
      };

      if (size.x > 0 && size.y > 0) {
        applyBounds();
      } else {
        console.warn('[Leaflet Diagnostic] Deferring fitBounds because map size is 0x0.');
        map.invalidateSize();
        setTimeout(applyBounds, 200);
      }
    }
  }, [locations, isDark]);

  // Center map on specific marker
  function handleLocateMarker(loc) {
    if (!mapInstanceRef.current || loc.latitude == null || loc.longitude == null) return;
    const lat = Number(loc.latitude);
    const lng = Number(loc.longitude);

    console.log(`[Leaflet Diagnostic] Locating marker #${loc.id} at [${lat}, ${lng}].`);
    mapInstanceRef.current.invalidateSize();
    mapInstanceRef.current.flyTo([lat, lng], 13, {
      duration: 1.2,
    });

    const marker = markersMapRef.current.get(loc.id);
    if (marker) {
      marker.openPopup();
    }
  }

  const totalScans = Number(stats?.total ?? 0);
  const gpsCount = Number(stats?.gpsCount ?? 0);
  const geoIpCount = Number(stats?.geoIpCount ?? 0);
  const highRiskCount = Number(stats?.highRiskCount ?? 0);

  const gpsPercentage =
    totalScans > 0 ? Math.round((gpsCount / totalScans) * 100) : 0;
  const geoIpPercentage =
    totalScans > 0 ? Math.round((geoIpCount / totalScans) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div
        className={`rounded-2xl border p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
          isDark
            ? 'bg-gradient-to-r from-emerald-950/40 via-cyan-950/20 to-slate-900 border-emerald-500/30'
            : 'bg-gradient-to-r from-blue-50 via-cyan-50 to-white border-blue-200'
        }`}
      >
        <div className="flex items-start gap-4">
          <div
            className={`rounded-xl p-3 shrink-0 ${
              isDark ? 'bg-emerald-500/20 text-emerald-400' : 'bg-blue-100 text-blue-600'
            }`}
          >
            <Compass size={24} className="animate-spin-slow" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                  isDark
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-blue-100 text-blue-700 border-blue-300'
                }`}
              >
                Verified Scan Locations
              </span>
              <span className="text-xs text-slate-400">User Scan-Time Coordinates</span>
            </div>
            <h3 className={`text-lg font-bold mt-1 ${textPrimary}`}>
              Device Scan Locations &amp; Geospatial Telemetry
            </h3>
            <p className={`text-xs mt-1 max-w-xl ${textMuted}`}>
              Visualizing verified per-scan GPS locations captured at scan submission (separate from user-submitted Reported Fraud Locations). Scan GPS records where a check was initiated — not remote fraudster origin.
            </p>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <Radio size={12} className="animate-pulse" /> Live Telemetry
          </span>
          <button
            type="button"
            onClick={fetchData}
            disabled={loading}
            className={`p-2 rounded-xl border transition ${
              isDark
                ? 'border-slate-800 bg-slate-900/60 text-slate-300 hover:text-white hover:bg-slate-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
            title="Refresh locations"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStatCard
          label="Total Geolocated Scans"
          value={totalScans.toLocaleString()}
          icon={MapPin}
          colorScheme="emerald"
          sublabel={!sourceFilter && !riskFilter && !periodFilter ? 'All consent-mapped scans' : 'Click to show all records'}
          loading={loading}
          active={!sourceFilter && !riskFilter && !periodFilter}
          onClick={() => {
            setSourceFilter('');
            setRiskFilter('');
            setPeriodFilter('');
            setPage(1);
          }}
        />
        <AdminStatCard
          label="GPS High Precision"
          value={gpsCount.toLocaleString()}
          icon={Satellite}
          colorScheme="cyan"
          sublabel={`${gpsPercentage}% of total (Device GPS)`}
          loading={loading}
          active={sourceFilter === 'GPS'}
          onClick={() => {
            if (sourceFilter === 'GPS') {
              setSourceFilter('');
            } else {
              setSourceFilter('GPS');
              setRiskFilter('');
            }
            setPage(1);
          }}
        />
        <AdminStatCard
          label="Geo-IP Fallbacks"
          value={geoIpCount.toLocaleString()}
          icon={Globe}
          colorScheme="blue"
          sublabel={`${geoIpPercentage}% of total (Regional IP)`}
          loading={loading}
          active={sourceFilter === 'GEO_IP'}
          onClick={() => {
            if (sourceFilter === 'GEO_IP') {
              setSourceFilter('');
            } else {
              setSourceFilter('GEO_IP');
              setRiskFilter('');
            }
            setPage(1);
          }}
        />
        <AdminStatCard
          label="High-Risk Hotspots"
          value={highRiskCount.toLocaleString()}
          icon={AlertTriangle}
          colorScheme="rose"
          sublabel="Risk score ≥ 60"
          loading={loading}
          active={riskFilter === 'High Risk Indicators'}
          onClick={() => {
            if (riskFilter === 'High Risk Indicators') {
              setRiskFilter('');
            } else {
              setRiskFilter('High Risk Indicators');
              setSourceFilter('');
            }
            setPage(1);
          }}
        />
      </div>

      {/* Filter Toolbar */}
      <div
        className={`rounded-2xl border p-4 flex flex-col gap-3 ${bgCard} ${border}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Source Filter */}
            <div className="flex items-center gap-1.5 text-xs">
              <Filter size={13} className={textMuted} />
              <select
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by Source"
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-slate-200'
                    : 'bg-white border-slate-300 text-slate-800'
                }`}
              >
                <option value="">All Sources</option>
                <option value="GPS">GPS Primary</option>
                <option value="GEO_IP">Geo-IP Fallback</option>
              </select>
            </div>

            {/* Risk Filter */}
            <select
              value={riskFilter}
              onChange={(e) => {
                setRiskFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Risk Category"
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-slate-200'
                  : 'bg-white border-slate-300 text-slate-800'
              }`}
            >
              <option value="">All Threat Risks</option>
              <option value="High Risk Indicators">High Risk (≥ 60)</option>
              <option value="Suspicious">Suspicious (30–59)</option>
              <option value="Low Risk Indicators">Low Risk (0–29)</option>
            </select>

            {/* Period Filter */}
            <select
              value={periodFilter}
              onChange={(e) => {
                setPeriodFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Timeframe"
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-slate-200'
                  : 'bg-white border-slate-300 text-slate-800'
              }`}
            >
              <option value="">All Time</option>
              <option value="24h">Last 24 Hours</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>

            {/* Scanner Type Filter */}
            <select
              value={scanTypeFilter}
              onChange={(e) => {
                setScanTypeFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Scanner Type"
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-slate-200'
                  : 'bg-white border-slate-300 text-slate-800'
              }`}
            >
              <option value="">All Scan Vectors</option>
              <option value="url">URL</option>
              <option value="sms">SMS</option>
              <option value="email">Email</option>
              <option value="upi">UPI</option>
            </select>

            <input
              type="text"
              value={cityFilter}
              onChange={(e) => { setCityFilter(e.target.value); setPage(1); }}
              placeholder="City"
              aria-label="Filter locations by city"
              className={`w-28 rounded-xl border px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-slate-200'
                  : 'bg-white border-slate-300 text-slate-800'
              }`}
            />
            <input
              type="text"
              value={stateFilter}
              onChange={(e) => { setStateFilter(e.target.value); setPage(1); }}
              placeholder="State"
              aria-label="Filter locations by state"
              className={`w-28 rounded-xl border px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-slate-200'
                  : 'bg-white border-slate-300 text-slate-800'
              }`}
            />
            <input
              type="date"
              value={startDateFilter}
              onChange={(e) => { setStartDateFilter(e.target.value); setPage(1); }}
              aria-label="Start Date"
              className={`rounded-xl border px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-slate-200'
                  : 'bg-white border-slate-300 text-slate-800'
              }`}
            />
            <input
              type="date"
              value={endDateFilter}
              onChange={(e) => { setEndDateFilter(e.target.value); setPage(1); }}
              aria-label="End Date"
              className={`rounded-xl border px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-slate-200'
                  : 'bg-white border-slate-300 text-slate-800'
              }`}
            />
          </div>

          {/* Legend */}
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 shadow-[0_0_6px_#f43f5e]" />
              <span className={textMuted}>High Risk</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500 shadow-[0_0_6px_#f59e0b]" />
              <span className={textMuted}>Suspicious</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-[0_0_6px_#10b981]" />
              <span className={textMuted}>Low Risk</span>
            </span>
          </div>
        </div>

        {/* Active Filter Pills Bar */}
        {(sourceFilter || riskFilter || scanTypeFilter || cityFilter || stateFilter || startDateFilter || endDateFilter || periodFilter) && (
          <div className={`flex flex-wrap items-center gap-2 pt-2.5 border-t ${border} text-xs`}>
            <span className={`text-[11px] font-semibold ${textMuted}`}>Active Filters:</span>
            {sourceFilter && (
              <button
                type="button"
                onClick={() => { setSourceFilter(''); setPage(1); }}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 transition cursor-pointer"
                title="Remove source filter"
              >
                Source: {sourceFilter === 'GPS' ? 'GPS Primary' : 'Geo-IP Historical'}
                <X size={11} />
              </button>
            )}
            {riskFilter && (
              <button
                type="button"
                onClick={() => { setRiskFilter(''); setPage(1); }}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 transition cursor-pointer"
                title="Remove risk filter"
              >
                Risk: {riskFilter}
                <X size={11} />
              </button>
            )}
            {scanTypeFilter && (
              <button
                type="button"
                onClick={() => { setScanTypeFilter(''); setPage(1); }}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-violet-500/15 text-violet-300 border border-violet-500/30 hover:bg-violet-500/25 transition cursor-pointer"
              >
                Vector: {scanTypeFilter.toUpperCase()}
                <X size={11} />
              </button>
            )}
            {cityFilter && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-700 text-slate-200">
                City: {cityFilter}
              </span>
            )}
            {stateFilter && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-700 text-slate-200">
                State: {stateFilter}
              </span>
            )}
            {periodFilter && (
              <button
                type="button"
                onClick={() => { setPeriodFilter(''); setPage(1); }}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 hover:bg-blue-500/25 transition cursor-pointer"
                title="Remove period filter"
              >
                Period: {periodFilter}
                <X size={11} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSourceFilter('');
                setRiskFilter('');
                setScanTypeFilter('');
                setCityFilter('');
                setStateFilter('');
                setStartDateFilter('');
                setEndDateFilter('');
                setPeriodFilter('');
                setPage(1);
              }}
              className={`text-[11px] font-medium underline ml-1 transition cursor-pointer ${textMuted} hover:text-white`}
            >
              Clear All Filters
            </button>
          </div>
        )}
      </div>

      {/* Interactive Map Visualizer */}
      <AdminCard header="Geospatial Threat Map" titleIcon={MapPin}>
        <div className="space-y-3">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-center justify-between">
              <span>{error}</span>
              <button
                type="button"
                onClick={fetchData}
                className="underline hover:text-white"
              >
                Retry
              </button>
            </div>
          )}

          <div
            className={`relative w-full h-[460px] min-h-[460px] rounded-2xl overflow-hidden border ${border}`}
            style={{ height: '460px', minHeight: '460px' }}
          >
            {/* Map Container DOM */}
            <div
              ref={mapContainerRef}
              style={{
                height: '460px',
                width: '100%',
                minHeight: '460px',
                position: 'relative',
                display: 'block',
              }}
              className={`w-full h-full z-0 ${isDark ? 'dark-map-container' : 'light-map-container'}`}
            />

            {/* Map Layer Switcher (Top-Right) */}
            <div
              className={`absolute top-3 right-3 z-[1000] flex items-center p-1 rounded-xl border shadow-lg backdrop-blur-md transition ${
                isDark
                  ? 'bg-slate-900/90 border-slate-700/80 text-slate-300 shadow-black/40'
                  : 'bg-white/95 border-slate-200/90 text-slate-700 shadow-slate-300/40'
              }`}
              role="group"
              aria-label="Map Layer Switcher"
            >
              <button
                type="button"
                onClick={() => setMapLayer('street')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mapLayer === 'street'
                    ? 'bg-cyan-500 text-white shadow-sm'
                    : isDark
                    ? 'hover:text-white hover:bg-slate-800/70'
                    : 'hover:text-slate-900 hover:bg-slate-100'
                }`}
                title="Street Map (Consistent English labels, roads & boundaries)"
              >
                <MapIcon size={13} />
                <span className="hidden sm:inline">Street</span>
              </button>

              <button
                type="button"
                onClick={() => setMapLayer('satellite')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mapLayer === 'satellite'
                    ? 'bg-cyan-500 text-white shadow-sm'
                    : isDark
                    ? 'hover:text-white hover:bg-slate-800/70'
                    : 'hover:text-slate-900 hover:bg-slate-100'
                }`}
                title="Satellite Map (Sub-meter true aerial photography)"
              >
                <Satellite size={13} />
                <span className="hidden sm:inline">Satellite</span>
              </button>

              <button
                type="button"
                onClick={() => setMapLayer('hybrid')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mapLayer === 'hybrid'
                    ? 'bg-cyan-500 text-white shadow-sm'
                    : isDark
                    ? 'hover:text-white hover:bg-slate-800/70'
                    : 'hover:text-slate-900 hover:bg-slate-100'
                }`}
                title="Hybrid Map (Satellite imagery + English roads & borders)"
              >
                <Layers size={13} />
                <span className="hidden sm:inline">Hybrid</span>
              </button>
            </div>

            {/* Tile Warning Banner if applicable */}
            {tileWarning && (
              <div className="absolute top-14 right-3 z-[1000] max-w-xs px-3 py-1.5 rounded-lg text-[11px] bg-amber-500/20 text-amber-200 border border-amber-500/40 backdrop-blur-md flex items-center justify-between gap-2 shadow-lg">
                <span>{tileWarning}</span>
                <button
                  type="button"
                  onClick={() => setTileWarning(null)}
                  className="text-amber-200 hover:text-white cursor-pointer"
                  title="Dismiss warning"
                >
                  <X size={12} />
                </button>
              </div>
            )}

            {/* Empty state overlay on map */}
            {!loading && locations.length === 0 && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/50 backdrop-blur-xs text-center p-6">
                <MapPin size={36} className="text-slate-500 mb-2" />
                <h4 className="text-sm font-semibold text-white">No Geolocated Scans Found</h4>
                <p className="text-xs text-slate-300 max-w-sm mt-1">
                  There are no scan origin records matching the selected filters. Scans with user consent will appear here.
                </p>
              </div>
            )}
          </div>
        </div>
      </AdminCard>

      {/* Telemetry Logs Table */}
      <AdminCard header="Geolocated Threat Scans Log" titleIcon={Layers}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className={`border-b ${border} ${textMuted} font-semibold uppercase tracking-wider`}>
                <th className="py-3 px-4">Scan ID</th>
                <th className="py-3 px-4">Telemetry Source</th>
                <th className="py-3 px-4">Coordinates / Region</th>
                <th className="py-3 px-4">Accuracy</th>
                <th className="py-3 px-4">Risk Level</th>
                <th className="py-3 px-4">Captured At</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {loading && locations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    <RefreshCw size={20} className="animate-spin mx-auto mb-2 text-cyan-400" />
                    Loading telemetry markers...
                  </td>
                </tr>
              ) : locations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No scan location records available.
                  </td>
                </tr>
              ) : (
                locations.map((row) => {
                  const isHighRisk = row.riskScore >= 60;
                  const isSuspicious = row.riskScore >= 30 && row.riskScore < 60;

                  return (
                    <tr
                      key={row.id}
                      className={`transition hover:${isDark ? 'bg-white/5' : 'bg-slate-50'}`}
                    >
                      {/* Scan ID & Type */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className={`font-mono font-bold ${textPrimary}`}>
                            #{row.scanId}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border uppercase ${
                              isDark
                                ? 'bg-slate-800 text-slate-300 border-slate-700'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {row.scanType}
                          </span>
                        </div>
                      </td>

                      {/* Source */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                            row.source === 'GPS'
                              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                              : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                          }`}
                        >
                          {row.source === 'GPS' ? <Satellite size={11} /> : <Globe size={11} />}
                          {row.source === 'GPS' ? 'GPS Primary' : 'Geo-IP Fallback'}
                        </span>
                      </td>

                      {/* Coordinates / Region */}
                      <td className="py-3 px-4">
                        <div>
                          <div className={`font-mono text-[11px] ${textPrimary}`}>
                            {row.latitude != null && row.longitude != null && Number.isFinite(Number(row.latitude)) && Number.isFinite(Number(row.longitude))
                              ? `${Number(row.latitude).toFixed(4)}, ${Number(row.longitude).toFixed(4)}`
                              : 'Unavailable'}
                          </div>
                          {(row.city || row.country) && (
                            <div className={`text-[10px] ${textMuted}`}>
                              {[row.city, row.region, row.country].filter(Boolean).join(', ')}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Accuracy */}
                      <td className="py-3 px-4">
                        <span className={textMuted}>
                          {row.accuracyMeters != null
                            ? `±${Math.round(row.accuracyMeters)}m`
                            : 'Approximate'}
                        </span>
                      </td>

                      {/* Risk */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isHighRisk
                              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              : isSuspicious
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          }`}
                        >
                          {row.riskScore}/100 • {row.riskCategory}
                        </span>
                      </td>

                      {/* Captured At */}
                      <td className="py-3 px-4">
                        <span className={textMuted}>
                          {row.capturedAt ? new Date(row.capturedAt).toLocaleString() : '—'}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleLocateMarker(row)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition border ${
                            isDark
                              ? 'border-slate-700 bg-slate-800 text-cyan-400 hover:bg-cyan-500/20 hover:border-cyan-500/40'
                              : 'border-slate-300 bg-white text-blue-600 hover:bg-blue-50'
                          }`}
                        >
                          <Crosshair size={12} /> Locate
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Toolbar */}
        {pagination.totalPages > 1 && (
          <div
            className={`mt-4 pt-4 border-t ${border} flex items-center justify-between text-xs ${textMuted}`}
          >
            <span>
              Showing Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className={`p-1.5 rounded-lg border transition disabled:opacity-40 disabled:cursor-not-allowed ${
                  isDark
                    ? 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                disabled={page >= pagination.totalPages}
                className={`p-1.5 rounded-lg border transition disabled:opacity-40 disabled:cursor-not-allowed ${
                  isDark
                    ? 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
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
