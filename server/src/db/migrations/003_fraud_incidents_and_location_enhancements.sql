-- CyberShield Migration 003 — Fraud Incidents & Scan Location Enhancements
-- Strictly separates verified GPS Scan Location (`scan_locations`) from
-- User-Reported Fraud Location (`fraud_incidents`).
-- Additive and non-destructive: preserves all existing users, scans, and scan_locations.

-- 1. Add user_id and state columns to scan_locations (when absent)
ALTER TABLE scan_locations
  ADD COLUMN IF NOT EXISTS user_id INT UNSIGNED NULL AFTER scan_id,
  ADD COLUMN IF NOT EXISTS state VARCHAR(100) NULL AFTER city;

ALTER TABLE scan_locations
  ADD INDEX IF NOT EXISTS idx_scan_locations_user_id (user_id),
  ADD INDEX IF NOT EXISTS idx_scan_locations_city_state (state, city);

-- 2. Create separate fraud_incidents table for user-submitted Reported Fraud Locations
CREATE TABLE IF NOT EXISTS fraud_incidents (
  id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id             INT UNSIGNED NOT NULL COMMENT 'Authenticated reporter user ID',
  scan_id             INT UNSIGNED NULL     COMMENT 'Optional linked scan ID belonging to the same user',
  incident_city       VARCHAR(100) NULL,
  incident_state      VARCHAR(100) NULL,
  incident_country    VARCHAR(100) NULL DEFAULT 'India',
  approx_latitude     DECIMAL(10, 7) NULL   COMMENT 'Optional user-supplied approximate coordinates only',
  approx_longitude    DECIMAL(10, 7) NULL   COMMENT 'Optional user-supplied approximate coordinates only',
  incident_date       DATE         NOT NULL,
  fraud_category      VARCHAR(80)  NOT NULL,
  transaction_ref     VARCHAR(120) NULL     COMMENT 'Non-sensitive reference ID only — never OTP/PIN/password',
  description         VARCHAR(1500) NOT NULL,
  verification_status ENUM('USER_REPORTED_UNVERIFIED','REVIEWED') NOT NULL DEFAULT 'USER_REPORTED_UNVERIFIED',
  created_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  KEY idx_fraud_incidents_user_created (user_id, created_at DESC),
  KEY idx_fraud_incidents_scan_id (scan_id),
  KEY idx_fraud_incidents_date (incident_date),
  KEY idx_fraud_incidents_category (fraud_category),
  KEY idx_fraud_incidents_location (incident_state, incident_city),

  CONSTRAINT fk_fraud_incidents_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT fk_fraud_incidents_scan
    FOREIGN KEY (scan_id) REFERENCES scans (id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
