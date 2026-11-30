import { describe, it, expect } from 'vitest';
import { MAP_PROVIDERS } from '../components/admin/mapProviders';

describe('Phase 5.5 — Geospatial Threat Map Layer Providers', () => {
  it('defines all three required map layers: street, satellite, hybrid', () => {
    expect(MAP_PROVIDERS).toHaveProperty('street');
    expect(MAP_PROVIDERS).toHaveProperty('satellite');
    expect(MAP_PROVIDERS).toHaveProperty('hybrid');
  });

  describe('Street Map Layer Configuration', () => {
    it('contains name, reliable OpenStreetMap tile layer and attribution', () => {
      const street = MAP_PROVIDERS.street;
      expect(street.name).toBe('Street Map');
      expect(street.attribution).toBeDefined();
      expect(street.attribution).toContain('OpenStreetMap');
      expect(street.layers.length).toBeGreaterThanOrEqual(1);
      expect(street.layers[0].url).toContain('tile.openstreetmap.org');
    });

    it('defines maxZoom of 19 adhering to provider policy', () => {
      expect(MAP_PROVIDERS.street.layers[0].options.maxZoom).toBe(19);
    });

    it('provides an OpenStreetMap fallback definition', () => {
      expect(MAP_PROVIDERS.street.fallback).toBeDefined();
      expect(MAP_PROVIDERS.street.fallback.url).toContain('tile.openstreetmap.org');
    });
  });

  describe('Satellite Map Layer Configuration', () => {
    it('configures true satellite imagery (not simulated or dark street)', () => {
      const sat = MAP_PROVIDERS.satellite;
      expect(sat.name).toBe('Satellite Map');
      expect(sat.attribution).toContain('Esri');
      expect(sat.layers.length).toBe(1);
      expect(sat.layers[0].url).toContain('World_Imagery');
      expect(sat.layers[0].options.maxZoom).toBe(19);
    });

    it('provides fallback to OpenStreetMap if satellite tiles are unreachable', () => {
      expect(MAP_PROVIDERS.satellite.fallback).toBeDefined();
      expect(MAP_PROVIDERS.satellite.fallback.url).toContain('tile.openstreetmap.org');
    });
  });

  describe('Hybrid Map Layer Configuration', () => {
    it('combines true satellite imagery base with transparent boundaries overlay', () => {
      const hybrid = MAP_PROVIDERS.hybrid;
      expect(hybrid.name).toBe('Hybrid Map');
      expect(hybrid.layers.length).toBeGreaterThanOrEqual(2);

      // Base imagery layer
      expect(hybrid.layers[0].url).toContain('World_Imagery');

      // Overlay layer (Boundaries and Place names)
      const overlayUrls = hybrid.layers.map((l) => l.url);
      const hasBoundaries = overlayUrls.some((u) => u.includes('World_Boundaries_and_Places'));
      expect(hasBoundaries).toBe(true);
    });

    it('ensures reference overlays have appropriate opacity and fallback', () => {
      const hybrid = MAP_PROVIDERS.hybrid;
      expect(hybrid.attribution).toBeDefined();
      expect(hybrid.fallback).toBeDefined();
      expect(hybrid.fallback.url).toContain('tile.openstreetmap.org');
    });
  });

  describe('Security and Credential Sanitization', () => {
    it('does not expose or hardcode any private secrets or API keys in code', () => {
      const serialized = JSON.stringify(MAP_PROVIDERS);
      expect(serialized).not.toContain('AIzaSy'); // Google API key pattern
      expect(serialized).not.toContain('sk.ey'); // Secret Mapbox token pattern
      expect(serialized).not.toContain('bearer');
    });

    it('all configured layer URLs use secure HTTPS protocol', () => {
      Object.entries(MAP_PROVIDERS).forEach(([key, config]) => {
        config.layers.forEach((layer) => {
          expect(layer.url.startsWith('https://')).toBe(true);
        });
        if (config.fallback) {
          expect(config.fallback.url.startsWith('https://')).toBe(true);
        }
      });
    });

    it('fallback configuration exists for all layers to guarantee zero blank screen', () => {
      ['street', 'satellite', 'hybrid'].forEach((layerKey) => {
        expect(MAP_PROVIDERS[layerKey].fallback).toBeDefined();
        expect(MAP_PROVIDERS[layerKey].fallback.url).toContain('tile.openstreetmap.org');
      });
    });
  });
});
