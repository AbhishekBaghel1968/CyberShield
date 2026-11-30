-- CyberShield Phase 3 — Database Schema
-- Run this script against your MySQL instance AFTER creating the database:
--   CREATE DATABASE cybershield CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--   USE cybershield;
--   SOURCE /path/to/schema.sql;

-- ─── users ────────────────────────────────────────────────────────────────────
-- Holds future registered user accounts.
-- password_hash: NEVER store plaintext passwords.
-- role: 'user' (default) or 'admin'.
-- Authentication and registration APIs are out of scope for Phase 3.

CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  name          VARCHAR(120)     NOT NULL,
  email         VARCHAR(254)     NOT NULL,
  password_hash VARCHAR(255)     NOT NULL COMMENT 'bcrypt hash — never plaintext',
  role          ENUM('user','admin') NOT NULL DEFAULT 'user',
  created_at    DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role_created (role, created_at DESC),
  KEY idx_users_created_at (created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ─── scans ────────────────────────────────────────────────────────────────────
-- One row per analysis request received by the backend.
--
-- Privacy design decisions:
--   • input_summary: stores only a short, non-sensitive label (e.g. hostname or
--     "email scan") — never the full submitted content.
--   • indicators_json: stores matched indicator IDs and weights, NOT the raw input.
--   • No OTPs, PINs, passwords, or banking messages are persisted.
--   • user_id is nullable — will be linked to users once auth is implemented.

CREATE TABLE IF NOT EXISTS scans (
  id              INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  user_id         INT UNSIGNED     NULL     COMMENT 'NULL until authentication is implemented',
  scan_type       ENUM('url','sms','email','upi') NOT NULL,
  input_summary   VARCHAR(512)     NOT NULL COMMENT 'Short non-sensitive label only',
  risk_score      TINYINT UNSIGNED NOT NULL,          -- 0–100
  risk_category   VARCHAR(50)      NOT NULL,          -- e.g. "High Risk Indicators"
  indicators_json JSON             NOT NULL,          -- array of {id, label, weight}
  created_at      DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  KEY idx_scans_scan_type  (scan_type),
  KEY idx_scans_created_at (created_at),
  KEY idx_scans_user_id    (user_id),
  KEY idx_scans_user_created (user_id, created_at DESC),
  KEY idx_scans_risk_created (risk_score, created_at DESC),

  CONSTRAINT fk_scans_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ─── scan_locations (Phase 5.5) ───────────────────────────────────────────────
-- Consent-based GPS and Geo-IP telemetry metadata associated with scans.
-- Privacy rules:
--   • Never collected without explicit user consent/allow action.
--   • Raw client IP address is NEVER stored in this table.
--   • GPS provides exact coordinates and accuracy radius; Geo-IP provides approximate city/country.
--   • Scans without location remain 100% valid.

CREATE TABLE IF NOT EXISTS scan_locations (
  id              INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  scan_id         INT UNSIGNED      NOT NULL,
  user_id         INT UNSIGNED      NULL     COMMENT 'Authenticated user ID associated with scan',
  latitude        DECIMAL(10, 7)    NULL     COMMENT 'GPS or approximate Geo-IP latitude (-90 to 90)',
  longitude       DECIMAL(10, 7)    NULL     COMMENT 'GPS or approximate Geo-IP longitude (-180 to 180)',
  accuracy_meters FLOAT             NULL     COMMENT 'Accuracy radius in meters (GPS only)',
  location_source ENUM('GPS','GEO_IP') NOT NULL COMMENT 'Origin source of telemetry',
  city            VARCHAR(100)      NULL,
  state           VARCHAR(100)      NULL,
  region          VARCHAR(100)      NULL,
  country         VARCHAR(100)      NULL,
  country_code    VARCHAR(10)       NULL,
  captured_at     DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at      DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_scan_locations_scan_id (scan_id),
  KEY idx_scan_locations_user_id (user_id),
  KEY idx_scan_locations_source (location_source),
  KEY idx_scan_locations_captured_at (captured_at),
  KEY idx_scan_loc_source_captured (location_source, captured_at DESC),

  CONSTRAINT fk_scan_locations_scan
    FOREIGN KEY (scan_id) REFERENCES scans (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT fk_scan_locations_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ─── fraud_incidents (Reported Fraud Locations) ─────────────────────────────
-- Strictly separate from scan_locations (device GPS at scan time).
-- Stores optional user-reported fraud incident details and unverified fraud
-- origin metadata submitted inside the Fraud Incident Report workflow.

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
