-- CyberShield Phase 5.7 — Database Performance Optimization Indexes
-- Safe, non-blocking index additions to optimize admin telemetry, scan pagination, and user filtering.

-- 1. Optimize user scan history retrieval (WHERE user_id = ? ORDER BY created_at DESC)
-- Prevents filesort and enables index-only scan traversal.
ALTER TABLE scans
  ADD INDEX idx_scans_user_created (user_id, created_at DESC);

-- 2. Optimize risk score filtering and threat aggregation (risk_score >= 60)
ALTER TABLE scans
  ADD INDEX idx_scans_risk_created (risk_score, created_at DESC);

-- 3. Optimize admin users filtering by role and sorting by registration date
ALTER TABLE users
  ADD INDEX idx_users_role_created (role, created_at DESC);

-- 4. Optimize default admin users pagination by created_at DESC
ALTER TABLE users
  ADD INDEX idx_users_created_at (created_at DESC);

-- 5. Optimize geolocated threat map filtering by telemetry source with time sorting
ALTER TABLE scan_locations
  ADD INDEX idx_scan_loc_source_captured (location_source, captured_at DESC);
