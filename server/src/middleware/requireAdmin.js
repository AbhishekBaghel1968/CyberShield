/**
 * CyberShield Phase 4 — requireAdmin Middleware
 *
 * Must be chained AFTER requireAuth:
 *   router.get('/admin-only', requireAuth, requireAdmin, handler)
 *
 * Checks req.user.role === 'admin'. Returns 403 if not.
 * Returns 401 if requireAuth was somehow skipped (safety net).
 */

'use strict';

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required.',
    });
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      error: 'Administrator access required.',
    });
  }

  return next();
}

module.exports = requireAdmin;
