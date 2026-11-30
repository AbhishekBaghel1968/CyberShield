/**
 * CyberShield — PM2 Production Process Manager Configuration
 *
 * Deployment Topology Note (V-13):
 *   `rateLimiter.js` uses process-local MemoryStore and `geoIpService.js` uses
 *   an in-memory TTL Map. Therefore, PM2 is intentionally configured as a safe
 *   single-instance fork (`instances: 1`) to guarantee consistent per-IP rate limits
 *   and prevent concurrent startup index checks.
 *
 *   To scale horizontally to cluster mode (`instances: 'max'`), first migrate
 *   `rateLimiter.js` to a shared Redis store (e.g. `rate-limit-redis`).
 *
 * Usage:
 *   pm2 start ecosystem.config.cjs --env production
 *   pm2 save && pm2 startup
 */

module.exports = {
  apps: [
    {
      name: 'cybershield-api',
      cwd: './server',
      script: 'src/index.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '512M',
      env_staging: {
        NODE_ENV: 'staging',
        PORT: 5000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      merge_logs: true,
      time: true,
    },
  ],
};
