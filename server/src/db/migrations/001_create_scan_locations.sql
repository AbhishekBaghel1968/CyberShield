-- CyberShield Phase 5.5 — Scan Locations Migration
-- Run this script to add consent-based GPS and Geo-IP telemetry metadata.

CREATE TABLE IF NOT EXISTS scan_locations (
  id              INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  scan_id         INT UNSIGNED      NOT NULL,
  latitude        DECIMAL(10, 7)    NULL     COMMENT 'GPS or approximate Geo-IP latitude (-90 to 90)',
  longitude       DECIMAL(10, 7)    NULL     COMMENT 'GPS or approximate Geo-IP longitude (-180 to 180)',
  accuracy_meters FLOAT             NULL     COMMENT 'Accuracy radius in meters (GPS only)',
  location_source ENUM('GPS','GEO_IP') NOT NULL COMMENT 'Origin source of telemetry',
  city            VARCHAR(100)      NULL,
  region          VARCHAR(100)      NULL,
  country         VARCHAR(100)      NULL,
  country_code    VARCHAR(10)       NULL,
  captured_at     DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at      DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_scan_locations_scan_id (scan_id),
  KEY idx_scan_locations_source (location_source),
  KEY idx_scan_locations_captured_at (captured_at),

  CONSTRAINT fk_scan_locations_scan
    FOREIGN KEY (scan_id) REFERENCES scans (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

