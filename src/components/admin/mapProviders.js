/**
 * Geospatial Map Tile Provider Configurations (Phase 5.5)
 *
 * Configures Street, Satellite, and Hybrid layers:
 *  - Street Map: Rock-solid OpenStreetMap primary layer (zero-config, high-speed, instant load)
 *  - Satellite Map: Real sub-meter aerial and satellite photographic imagery (Esri World Imagery)
 *  - Hybrid Map: Authentic satellite imagery + English administrative boundaries and place names
 *  - Automated fallback: Falls back gracefully to reliable OpenStreetMap if any satellite/remote provider is unreachable
 *  - Optional Mapbox integration: Activated if VITE_MAPBOX_ACCESS_TOKEN is configured
 */

const MAPBOX_TOKEN =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_MAPBOX_ACCESS_TOKEN;

const OSM_FALLBACK = {
  url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  options: {
    maxZoom: 19,
    subdomains: ['a', 'b', 'c'],
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
  },
};

export const MAP_PROVIDERS = MAPBOX_TOKEN
  ? {
      street: {
        name: 'Street Map',
        attribution:
          '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        layers: [
          {
            url: `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/{z}/{x}/{y}?access_token=${MAPBOX_TOKEN}`,
            options: {
              maxZoom: 19,
              attribution:
                '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
              tileSize: 512,
              zoomOffset: -1,
            },
          },
        ],
        fallback: OSM_FALLBACK,
      },
      satellite: {
        name: 'Satellite Map',
        attribution:
          '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        layers: [
          {
            url: `https://api.mapbox.com/styles/v1/mapbox/satellite-v9/tiles/{z}/{x}/{y}?access_token=${MAPBOX_TOKEN}`,
            options: {
              maxZoom: 19,
              attribution:
                '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
              tileSize: 512,
              zoomOffset: -1,
            },
          },
        ],
        fallback: OSM_FALLBACK,
      },
      hybrid: {
        name: 'Hybrid Map',
        attribution:
          '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        layers: [
          {
            url: `https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/{z}/{x}/{y}?access_token=${MAPBOX_TOKEN}`,
            options: {
              maxZoom: 19,
              attribution:
                '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
              tileSize: 512,
              zoomOffset: -1,
            },
          },
        ],
        fallback: OSM_FALLBACK,
      },
    }
  : {
      street: {
        name: 'Street Map',
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
        layers: [
          {
            url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
            options: {
              maxZoom: 19,
              subdomains: ['a', 'b', 'c'],
              attribution:
                '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
            },
          },
        ],
        fallback: OSM_FALLBACK,
      },
      satellite: {
        name: 'Satellite Map',
        attribution:
          '&copy; <a href="https://www.esri.com" target="_blank" rel="noopener noreferrer">Esri</a> &mdash; Source: Esri, Maxar, Earthstar Geographics, USDA, USGS, AeroGRID, IGN, GIS Community',
        layers: [
          {
            url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            options: {
              maxZoom: 19,
              attribution:
                '&copy; <a href="https://www.esri.com" target="_blank" rel="noopener noreferrer">Esri</a> &mdash; Source: Esri, Maxar, Earthstar Geographics',
            },
          },
        ],
        fallback: OSM_FALLBACK,
      },
      hybrid: {
        name: 'Hybrid Map',
        attribution:
          '&copy; <a href="https://www.esri.com" target="_blank" rel="noopener noreferrer">Esri</a> &mdash; Imagery: Esri, Maxar; Labels: Esri, TomTom',
        layers: [
          {
            // Base True Satellite Imagery
            url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            options: {
              maxZoom: 19,
              attribution:
                '&copy; <a href="https://www.esri.com" target="_blank" rel="noopener noreferrer">Esri</a> &mdash; Source: Esri, Maxar, Earthstar Geographics',
            },
          },
          {
            // Overlay: Boundaries and Place Names
            url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
            options: {
              maxZoom: 19,
              opacity: 0.95,
            },
          },
        ],
        fallback: OSM_FALLBACK,
      },
    };
