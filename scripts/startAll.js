#!/usr/bin/env node
/**
 * CyberShield — Reliable Cross-Platform Startup Script
 *
 * Ensures:
 * 1. Exactly one Backend (port 5000) and one Frontend (port 5173) instance run.
 * 2. Reuses existing healthy CyberShield services without throwing EADDRINUSE.
 * 3. Never kills foreign or unrelated processes; detects conflicts and displays clear errors.
 * 4. Waits for readiness before opening http://localhost:5173 in the default browser.
 * 5. On Ctrl+C (SIGINT/SIGTERM), terminates ONLY child processes spawned by this run,
 *    preserving previously running reused services.
 */

import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, exec, execSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BACKEND_PORT = 5000;
const FRONTEND_PORT = 5173;
const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_DIR = path.join(ROOT_DIR, 'server');
const VITE_BIN = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
const BACKEND_ENTRY = path.join(SERVER_DIR, 'src', 'index.js');

const NO_OPEN =
  process.env.CYBERSHIELD_NO_OPEN === 'true' ||
  process.env.NO_OPEN === 'true' ||
  process.env.CI === 'true' ||
  process.argv.includes('--no-open') ||
  process.argv.includes('--headless');

let backendProc = null;
let frontendProc = null;
let reusedBackend = false;
let reusedFrontend = false;
let spawnedBackend = false;
let spawnedFrontend = false;
let isShuttingDown = false;
let browserOpened = false;

/**
 * Check if a port is currently open/listening.
 */
function isPortListening(port, host = '127.0.0.1', timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;

    socket.setTimeout(timeoutMs);

    socket.once('connect', () => {
      if (!settled) {
        settled = true;
        socket.destroy();
        resolve(true);
      }
    });

    socket.once('timeout', () => {
      if (!settled) {
        settled = true;
        socket.destroy();
        resolve(true);
      }
    });

    socket.once('error', (err) => {
      if (!settled) {
        settled = true;
        socket.destroy();
        if (err.code === 'ECONNREFUSED') {
          resolve(false);
        } else {
          resolve(true);
        }
      }
    });

    socket.connect(port, host);
  });
}

/**
 * Probe backend health endpoint (GET /api/health).
 */
function checkBackendHealth(timeoutMs = 2500) {
  return new Promise((resolve) => {
    let settled = false;
    const req = http.get(
      `http://127.0.0.1:${BACKEND_PORT}/api/health`,
      { timeout: timeoutMs },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => {
          rawData += chunk;
        });
        res.on('end', () => {
          if (settled) return;
          settled = true;
          try {
            const data = JSON.parse(rawData);
            if (res.statusCode === 200 && data.service === 'CyberShield API') {
              resolve({ healthy: true, data });
            } else {
              resolve({
                healthy: false,
                reason: `Unexpected response: status ${res.statusCode}, service "${data.service ?? 'unknown'}"`,
              });
            }
          } catch {
            resolve({ healthy: false, reason: 'Invalid JSON response from health endpoint' });
          }
        });
      }
    );

    req.on('error', (err) => {
      if (!settled) {
        settled = true;
        resolve({ healthy: false, error: err.code || err.message });
      }
    });

    req.on('timeout', () => {
      if (!settled) {
        settled = true;
        req.destroy();
        resolve({ healthy: false, error: 'TIMEOUT' });
      }
    });
  });
}

/**
 * Probe frontend health (GET /).
 */
function checkFrontendHealth(timeoutMs = 2500) {
  return new Promise((resolve) => {
    let settled = false;
    const req = http.get(
      `http://127.0.0.1:${FRONTEND_PORT}/`,
      { timeout: timeoutMs },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => {
          rawData += chunk;
          if (rawData.length > 50000) {
            req.destroy();
          }
        });
        res.on('end', () => {
          if (settled) return;
          settled = true;
          const isViteOrCyberShield =
            res.statusCode === 200 &&
            (rawData.includes('CyberShield') ||
              rawData.includes('/src/main.jsx') ||
              rawData.includes('@vite/client'));
          if (isViteOrCyberShield) {
            resolve({ healthy: true });
          } else {
            resolve({ healthy: false, reason: `Unexpected content or HTTP ${res.statusCode}` });
          }
        });
        res.on('close', () => {
          if (!settled) {
            settled = true;
            const isViteOrCyberShield =
              res.statusCode === 200 &&
              (rawData.includes('CyberShield') ||
                rawData.includes('/src/main.jsx') ||
                rawData.includes('@vite/client'));
            if (isViteOrCyberShield) {
              resolve({ healthy: true });
            } else {
              resolve({ healthy: false, reason: 'Connection closed early' });
            }
          }
        });
      }
    );

    req.on('error', (err) => {
      if (!settled) {
        settled = true;
        resolve({ healthy: false, error: err.code || err.message });
      }
    });

    req.on('timeout', () => {
      if (!settled) {
        settled = true;
        req.destroy();
        resolve({ healthy: false, error: 'TIMEOUT' });
      }
    });
  });
}

/**
 * Open default browser on the target URL (only once).
 */
function openBrowser(url) {
  if (NO_OPEN || browserOpened) return;
  browserOpened = true;

  console.log(`\x1b[36m[CyberShield] Opening ${url} in default browser...\x1b[0m`);
  let cmd;
  if (process.platform === 'win32') {
    cmd = `start "" "${url}"`;
  } else if (process.platform === 'darwin') {
    cmd = `open "${url}"`;
  } else {
    cmd = `xdg-open "${url}"`;
  }

  exec(cmd, { shell: true }, (err) => {
    if (err) {
      console.warn(`\x1b[33m[CyberShield] Notice: Could not launch browser automatically: ${err.message}\x1b[0m`);
    }
  });
}

/**
 * Prefix and stream child process output to terminal.
 */
function pipeOutput(stream, prefix, colorCode) {
  if (!stream) return;
  let remaining = '';
  stream.on('data', (chunk) => {
    remaining += chunk.toString();
    const lines = remaining.split(/\r?\n/);
    remaining = lines.pop();
    for (const line of lines) {
      if (line.length > 0) {
        console.log(`\x1b[${colorCode}m[${prefix}]\x1b[0m ${line}`);
      }
    }
  });
  stream.on('end', () => {
    if (remaining.trim().length > 0) {
      console.log(`\x1b[${colorCode}m[${prefix}]\x1b[0m ${remaining}`);
    }
  });
}

/**
 * Kill a process and its child tree cleanly.
 */
function killProcess(pid, name) {
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /pid ${pid} /T /F`, { stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGTERM');
    }
    console.log(`\x1b[90m[CyberShield] Terminated spawned ${name} (PID: ${pid}).\x1b[0m`);
  } catch {
    // Process might already have exited
  }
}

/**
 * Clean shutdown handler: only terminates processes spawned by this run.
 */
function cleanup(exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log('\n\x1b[33m[CyberShield] Shutting down...\x1b[0m');

  if (spawnedBackend && !reusedBackend && backendProc && backendProc.pid) {
    killProcess(backendProc.pid, 'Backend');
  } else if (reusedBackend) {
    console.log('\x1b[90m[CyberShield] Preserving running Backend on port 5000 (reused).\x1b[0m');
  }

  if (spawnedFrontend && !reusedFrontend && frontendProc && frontendProc.pid) {
    killProcess(frontendProc.pid, 'Frontend');
  } else if (reusedFrontend) {
    console.log('\x1b[90m[CyberShield] Preserving running Frontend on port 5173 (reused).\x1b[0m');
  }

  console.log('\x1b[32m[CyberShield] Shutdown complete.\x1b[0m');
  process.exit(exitCode);
}

process.on('SIGINT', () => cleanup(0));
process.on('SIGTERM', () => cleanup(0));
process.on('SIGHUP', () => cleanup(0));

function spawnBackend() {
  console.log('\x1b[34m[CyberShield] Starting backend on port 5000...\x1b[0m');
  backendProc = spawn(process.execPath, [BACKEND_ENTRY], {
    cwd: SERVER_DIR,
    stdio: ['inherit', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(BACKEND_PORT) },
  });
  spawnedBackend = true;

  pipeOutput(backendProc.stdout, 'BACKEND', '32');
  pipeOutput(backendProc.stderr, 'BACKEND', '31');

  backendProc.on('exit', (code, signal) => {
    if (!isShuttingDown) {
      console.error(`\x1b[31m[CyberShield] Backend process exited unexpectedly with code ${code ?? signal}\x1b[0m`);
      cleanup(1);
    }
  });
}

function spawnFrontend() {
  console.log('\x1b[34m[CyberShield] Starting frontend on port 5173...\x1b[0m');
  frontendProc = spawn(process.execPath, [VITE_BIN], {
    cwd: ROOT_DIR,
    stdio: ['inherit', 'pipe', 'pipe'],
    env: { ...process.env },
  });
  spawnedFrontend = true;

  pipeOutput(frontendProc.stdout, 'FRONTEND', '36');
  pipeOutput(frontendProc.stderr, 'FRONTEND', '33');

  frontendProc.on('exit', (code, signal) => {
    if (!isShuttingDown) {
      console.error(`\x1b[31m[CyberShield] Frontend process exited unexpectedly with code ${code ?? signal}\x1b[0m`);
      cleanup(1);
    }
  });
}

async function main() {
  console.log('\x1b[1;35m========================================================\x1b[0m');
  console.log('\x1b[1;35m        CyberShield — Service Orchestrator              \x1b[0m');
  console.log('\x1b[1;35m========================================================\x1b[0m\n');

  // Step 1: Probe Backend port 5000
  const backendPortBusy = await isPortListening(BACKEND_PORT);
  if (backendPortBusy) {
    const health = await checkBackendHealth();
    if (health.healthy) {
      console.log(`\x1b[32m[CyberShield] Detected healthy Backend running on port ${BACKEND_PORT}. Reusing instance.\x1b[0m`);
      reusedBackend = true;
    } else {
      console.error(
        `\x1b[31m[CyberShield] CONFLICT ERROR: Port ${BACKEND_PORT} is in use by an unrecognized or unhealthy process.\x1b[0m\n` +
          `\x1b[31m  Details: ${health.reason || health.error || 'Port occupied'}\x1b[0m\n` +
          `\x1b[31m  CyberShield will NOT terminate foreign processes.\x1b[0m\n` +
          `\x1b[33m  Please terminate the conflicting process on port ${BACKEND_PORT} and retry.\x1b[0m`
      );
      process.exit(1);
    }
  } else {
    spawnBackend();
  }

  // Step 2: Probe Frontend port 5173
  const frontendPortBusy = await isPortListening(FRONTEND_PORT);
  if (frontendPortBusy) {
    const health = await checkFrontendHealth();
    if (health.healthy) {
      console.log(`\x1b[32m[CyberShield] Detected healthy Frontend running on port ${FRONTEND_PORT}. Reusing instance.\x1b[0m`);
      reusedFrontend = true;
    } else {
      console.error(
        `\x1b[31m[CyberShield] CONFLICT ERROR: Port ${FRONTEND_PORT} is in use by an unrecognized or unhealthy process.\x1b[0m\n` +
          `\x1b[31m  Details: ${health.reason || health.error || 'Port occupied'}\x1b[0m\n` +
          `\x1b[31m  CyberShield will NOT terminate foreign processes.\x1b[0m\n` +
          `\x1b[33m  Please terminate the conflicting process on port ${FRONTEND_PORT} and retry.\x1b[0m`
      );
      if (spawnedBackend && !reusedBackend) {
        cleanup(1);
      }
      process.exit(1);
    }
  } else {
    spawnFrontend();
  }

  // Step 3: Wait for readiness of any spawned services
  const startTime = Date.now();
  const TIMEOUT_MS = 25000;
  let backendReady = reusedBackend;
  let frontendReady = reusedFrontend;

  process.stdout.write('\x1b[34m[CyberShield] Waiting for services to be ready...\x1b[0m');

  while (Date.now() - startTime < TIMEOUT_MS) {
    if (!backendReady) {
      const bh = await checkBackendHealth(1000);
      if (bh.healthy) backendReady = true;
    }

    if (!frontendReady) {
      const fh = await checkFrontendHealth(1000);
      if (fh.healthy) frontendReady = true;
    }

    if (backendReady && frontendReady) {
      process.stdout.write(' \x1b[32mReady!\x1b[0m\n\n');
      break;
    }

    process.stdout.write('.');
    await new Promise((r) => setTimeout(r, 400));
  }

  if (!backendReady || !frontendReady) {
    console.error('\n\x1b[31m[CyberShield] Timeout waiting for services to become healthy.\x1b[0m');
    if (!backendReady) console.error('\x1b[31m  - Backend failed to report healthy on port 5000\x1b[0m');
    if (!frontendReady) console.error('\x1b[31m  - Frontend failed to report healthy on port 5173\x1b[0m');
    cleanup(1);
    return;
  }

  // Step 4: Display System Status Banner
  console.log('\x1b[1;32m========================================================\x1b[0m');
  console.log('\x1b[1;32m           CYBERSHIELD SERVICES ONLINE                  \x1b[0m');
  console.log('\x1b[1;32m========================================================\x1b[0m');
  console.log(`  Frontend:     \x1b[36mhttp://localhost:${FRONTEND_PORT}\x1b[0m (${reusedFrontend ? 'Reused existing' : 'Started'})`);
  console.log(`  Backend API:  \x1b[36mhttp://localhost:${BACKEND_PORT}\x1b[0m (${reusedBackend ? 'Reused existing' : 'Started'})`);
  console.log(`  Health Check: http://localhost:${BACKEND_PORT}/api/health`);
  console.log('\x1b[1;32m========================================================\x1b[0m');
  console.log('  Press \x1b[1;33mCtrl+C\x1b[0m at any time to shut down.\n');

  // Step 5: Automatically open default browser once
  openBrowser(`http://localhost:${FRONTEND_PORT}`);

  // Step 6: Keep process alive for signals
  setInterval(() => {}, 10000);
}

main().catch((err) => {
  console.error('\x1b[31m[CyberShield] Unexpected orchestrator error:\x1b[0m', err);
  cleanup(1);
});
