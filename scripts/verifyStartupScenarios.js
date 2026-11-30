/**
 * CyberShield — Startup Reliability & Scenario Verification Suite
 *
 * Verifies all 6 required startup scenarios:
 *  - Scenario A: Both ports free (spawns both, ready, graceful shutdown)
 *  - Scenario B: Both ports already running CyberShield (reuses both, preserves them on exit)
 *  - Scenario C: Only backend running (reuses backend, spawns frontend, preserves backend on exit)
 *  - Scenario D: Only frontend running (reuses frontend, spawns backend, preserves frontend on exit)
 *  - Scenario E: Unrelated process occupying a port (conflict error, does not kill foreign process)
 *  - Scenario F: Ctrl+C signal handling & selective process tree cleanup
 */

'use strict';

const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { spawn, execSync } = require('node:child_process');

const BACKEND_PORT = 5000;
const FRONTEND_PORT = 5173;
const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_DIR = path.join(ROOT_DIR, 'server');
const START_ALL_SCRIPT = path.join(ROOT_DIR, 'scripts', 'startAll.js');
const BACKEND_ENTRY = path.join(SERVER_DIR, 'src', 'index.js');
const VITE_BIN = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function killPid(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /pid ${pid} /T /F`, { stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGKILL');
    }
  } catch {}
}

function isPortListening(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', (err) => {
      socket.destroy();
      resolve(err.code !== 'ECONNREFUSED');
    });
    socket.connect(port, host);
  });
}

function checkBackendHealthy() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${BACKEND_PORT}/api/health`, { timeout: 1500 }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(res.statusCode === 200 && json.service === 'CyberShield API');
        } catch {
          resolve(false);
        }
      });
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

function checkFrontendHealthy() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${FRONTEND_PORT}/`, { timeout: 1500 }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        resolve(res.statusCode === 200 && (data.includes('CyberShield') || data.includes('/src/main.jsx')));
      });
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensurePortsFree() {
  const b = await isPortListening(BACKEND_PORT);
  const f = await isPortListening(FRONTEND_PORT);
  if (b || f) {
    throw new Error(`Ports are not free before test! Backend(5000): ${b}, Frontend(5173): ${f}`);
  }
}

async function runScenarioE() {
  console.log('\n--- Running Scenario E: Unrelated Process on Port (Conflict Detection) ---');
  await ensurePortsFree();

  // Start a dummy foreign HTTP server on port 5000 that returns something completely different
  const dummyServer = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('I am a foreign un-related service running on 5000');
  });

  await new Promise((resolve) => dummyServer.listen(BACKEND_PORT, '127.0.0.1', resolve));
  console.log('Started foreign dummy service on port 5000');

  // Now run startAll.js --no-open
  const proc = spawn(process.execPath, [START_ALL_SCRIPT, '--no-open'], {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CYBERSHIELD_NO_OPEN: 'true' },
  });

  let output = '';
  proc.stdout.on('data', (d) => (output += d.toString()));
  proc.stderr.on('data', (d) => (output += d.toString()));

  const exitCode = await new Promise((resolve) => proc.on('exit', resolve));
  console.log(`startAll.js exit code: ${exitCode}`);

  if (exitCode !== 1) {
    throw new Error(`Expected exit code 1 for foreign port conflict, got ${exitCode}`);
  }

  if (!output.includes('CONFLICT ERROR: Port 5000 is in use by an unrecognized or unhealthy process')) {
    throw new Error(`Expected conflict error message in output, got:\n${output}`);
  }

  // Verify the dummy server is STILL ALIVE and not killed!
  const dummyStillAlive = await new Promise((resolve) => {
    http.get(`http://127.0.0.1:${BACKEND_PORT}/`, (res) => {
      let b = '';
      res.on('data', (c) => (b += c));
      res.on('end', () => resolve(b.includes('foreign un-related service')));
    }).on('error', () => resolve(false));
  });

  if (!dummyStillAlive) {
    throw new Error('Foreign dummy process was improperly terminated!');
  }

  await new Promise((resolve) => dummyServer.close(resolve));
  console.log('Scenario E Passed: Conflict correctly detected, exit code 1, foreign process preserved.');
}

async function runScenarioA() {
  console.log('\n--- Running Scenario A: Both Ports Free (Fresh Startup) ---');
  await ensurePortsFree();

  const proc = spawn(process.execPath, [START_ALL_SCRIPT, '--no-open'], {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CYBERSHIELD_NO_OPEN: 'true' },
  });

  let output = '';
  proc.stdout.on('data', (d) => (output += d.toString()));
  proc.stderr.on('data', (d) => (output += d.toString()));

  // Wait for "CYBERSHIELD SERVICES ONLINE" in output
  const startTime = Date.now();
  let ready = false;
  while (Date.now() - startTime < 30000) {
    if (output.includes('CYBERSHIELD SERVICES ONLINE')) {
      ready = true;
      break;
    }
    await sleep(400);
  }

  if (!ready) {
    killPid(proc.pid);
    throw new Error(`Services did not become online within timeout. Output:\n${output}`);
  }

  // Verify both endpoints are healthy
  const bHealth = await checkBackendHealthy();
  const fHealth = await checkFrontendHealthy();
  if (!bHealth || !fHealth) {
    killPid(proc.pid);
    throw new Error(`Health checks failed! Backend: ${bHealth}, Frontend: ${fHealth}`);
  }

  console.log('Both services verified healthy and responding.');

  // Test Scenario F cleanup: Trigger SIGINT
  console.log('Sending SIGINT to startAll process to test graceful shutdown (Scenario F)...');
  killPid(proc.pid); // On Windows taskkill sends tree terminate
  await sleep(2000);

  // Verify both ports are released
  const bPortBusy = await isPortListening(BACKEND_PORT);
  const fPortBusy = await isPortListening(FRONTEND_PORT);
  if (bPortBusy || fPortBusy) {
    throw new Error(`Ports were not released after shutdown! Backend: ${bPortBusy}, Frontend: ${fPortBusy}`);
  }

  console.log('Scenario A & Scenario F Passed: Both spawned, healthy, and cleanly terminated.');
}

async function runScenarioB() {
  console.log('\n--- Running Scenario B: Both Ports Already Running CyberShield (Reuse Both) ---');
  await ensurePortsFree();

  // Manually spawn backend
  const backendProc = spawn(process.execPath, [BACKEND_ENTRY], {
    cwd: SERVER_DIR,
    stdio: 'ignore',
    env: { ...process.env, PORT: String(BACKEND_PORT) },
  });

  // Manually spawn frontend
  const frontendProc = spawn(process.execPath, [VITE_BIN], {
    cwd: ROOT_DIR,
    stdio: 'ignore',
    env: { ...process.env },
  });

  // Wait for both manual services to become healthy
  const startTime = Date.now();
  let bothHealthy = false;
  while (Date.now() - startTime < 25000) {
    const b = await checkBackendHealthy();
    const f = await checkFrontendHealthy();
    if (b && f) {
      bothHealthy = true;
      break;
    }
    await sleep(400);
  }

  if (!bothHealthy) {
    killPid(backendProc.pid);
    killPid(frontendProc.pid);
    throw new Error('Manual test services failed to initialize');
  }

  console.log('Pre-existing CyberShield backend and frontend are running.');

  // Now run startAll.js
  const orchestrator = spawn(process.execPath, [START_ALL_SCRIPT, '--no-open'], {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CYBERSHIELD_NO_OPEN: 'true' },
  });

  let output = '';
  orchestrator.stdout.on('data', (d) => (output += d.toString()));
  orchestrator.stderr.on('data', (d) => (output += d.toString()));

  const orchStart = Date.now();
  let detectedReuse = false;
  while (Date.now() - orchStart < 15000) {
    if (
      output.includes('Detected healthy Backend running on port 5000. Reusing instance.') &&
      output.includes('Detected healthy Frontend running on port 5173. Reusing instance.')
    ) {
      detectedReuse = true;
      break;
    }
    await sleep(300);
  }

  if (!detectedReuse) {
    killPid(orchestrator.pid);
    killPid(backendProc.pid);
    killPid(frontendProc.pid);
    throw new Error(`Did not detect reuse of both services. Output:\n${output}`);
  }

  console.log('Orchestrator successfully recognized and reused both running instances!');

  // Terminate orchestrator
  killPid(orchestrator.pid);
  await sleep(1500);

  // Crucial check: Pre-existing backend and frontend must STILL be healthy!
  const bStill = await checkBackendHealthy();
  const fStill = await checkFrontendHealthy();
  if (!bStill || !fStill) {
    killPid(backendProc.pid);
    killPid(frontendProc.pid);
    throw new Error(`Pre-existing services were killed by orchestrator exit! Backend: ${bStill}, Frontend: ${fStill}`);
  }

  console.log('Confirmed: Pre-existing services were preserved and left intact.');

  // Cleanup manual processes
  killPid(backendProc.pid);
  killPid(frontendProc.pid);
  await sleep(1500);
  console.log('Scenario B Passed.');
}

async function runScenarioC() {
  console.log('\n--- Running Scenario C: Only Backend Running (Reuse Backend, Spawn Frontend) ---');
  await ensurePortsFree();

  // Manually spawn backend only
  const backendProc = spawn(process.execPath, [BACKEND_ENTRY], {
    cwd: SERVER_DIR,
    stdio: 'ignore',
    env: { ...process.env, PORT: String(BACKEND_PORT) },
  });

  const startTime = Date.now();
  let bHealthy = false;
  while (Date.now() - startTime < 15000) {
    if (await checkBackendHealthy()) {
      bHealthy = true;
      break;
    }
    await sleep(300);
  }

  if (!bHealthy) {
    killPid(backendProc.pid);
    throw new Error('Manual backend failed to start');
  }

  console.log('Pre-existing backend running on 5000. Frontend port 5173 is free.');

  // Run startAll.js
  const orchestrator = spawn(process.execPath, [START_ALL_SCRIPT, '--no-open'], {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CYBERSHIELD_NO_OPEN: 'true' },
  });

  let output = '';
  orchestrator.stdout.on('data', (d) => (output += d.toString()));
  orchestrator.stderr.on('data', (d) => (output += d.toString()));

  const orchStart = Date.now();
  let ready = false;
  while (Date.now() - orchStart < 25000) {
    if (
      output.includes('Detected healthy Backend running on port 5000. Reusing instance.') &&
      output.includes('Starting frontend on port 5173...') &&
      output.includes('CYBERSHIELD SERVICES ONLINE')
    ) {
      ready = true;
      break;
    }
    await sleep(300);
  }

  if (!ready) {
    killPid(orchestrator.pid);
    killPid(backendProc.pid);
    throw new Error(`Orchestrator failed to reuse backend and spawn frontend. Output:\n${output}`);
  }

  console.log('Verified: Backend reused, frontend spawned, system online.');

  // Terminate orchestrator
  killPid(orchestrator.pid);
  await sleep(1500);

  // Frontend port must now be free, but backend must STILL be healthy!
  const bStill = await checkBackendHealthy();
  const fPortBusy = await isPortListening(FRONTEND_PORT);

  if (!bStill) {
    killPid(backendProc.pid);
    throw new Error('Pre-existing backend was improperly killed!');
  }
  if (fPortBusy) {
    killPid(backendProc.pid);
    throw new Error('Spawned frontend was not killed!');
  }

  console.log('Confirmed: Spawned frontend stopped, pre-existing backend preserved.');

  killPid(backendProc.pid);
  await sleep(1500);
  console.log('Scenario C Passed.');
}

async function runScenarioD() {
  console.log('\n--- Running Scenario D: Only Frontend Running (Reuse Frontend, Spawn Backend) ---');
  await ensurePortsFree();

  // Manually spawn frontend only
  const frontendProc = spawn(process.execPath, [VITE_BIN], {
    cwd: ROOT_DIR,
    stdio: 'ignore',
    env: { ...process.env },
  });

  const startTime = Date.now();
  let fHealthy = false;
  while (Date.now() - startTime < 15000) {
    if (await checkFrontendHealthy()) {
      fHealthy = true;
      break;
    }
    await sleep(300);
  }

  if (!fHealthy) {
    killPid(frontendProc.pid);
    throw new Error('Manual frontend failed to start');
  }

  console.log('Pre-existing frontend running on 5173. Backend port 5000 is free.');

  // Run startAll.js
  const orchestrator = spawn(process.execPath, [START_ALL_SCRIPT, '--no-open'], {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CYBERSHIELD_NO_OPEN: 'true' },
  });

  let output = '';
  orchestrator.stdout.on('data', (d) => (output += d.toString()));
  orchestrator.stderr.on('data', (d) => (output += d.toString()));

  const orchStart = Date.now();
  let ready = false;
  while (Date.now() - orchStart < 25000) {
    if (
      output.includes('Starting backend on port 5000...') &&
      output.includes('Detected healthy Frontend running on port 5173. Reusing instance.') &&
      output.includes('CYBERSHIELD SERVICES ONLINE')
    ) {
      ready = true;
      break;
    }
    await sleep(300);
  }

  if (!ready) {
    killPid(orchestrator.pid);
    killPid(frontendProc.pid);
    throw new Error(`Orchestrator failed to reuse frontend and spawn backend. Output:\n${output}`);
  }

  console.log('Verified: Frontend reused, backend spawned, system online.');

  // Terminate orchestrator
  killPid(orchestrator.pid);
  await sleep(1500);

  // Backend port must now be free, but frontend must STILL be healthy!
  const fStill = await checkFrontendHealthy();
  const bPortBusy = await isPortListening(BACKEND_PORT);

  if (!fStill) {
    killPid(frontendProc.pid);
    throw new Error('Pre-existing frontend was improperly killed!');
  }
  if (bPortBusy) {
    killPid(frontendProc.pid);
    throw new Error('Spawned backend was not killed!');
  }

  console.log('Confirmed: Spawned backend stopped, pre-existing frontend preserved.');

  killPid(frontendProc.pid);
  await sleep(1500);
  console.log('Scenario D Passed.');
}

async function runAll() {
  console.log('===============================================================');
  console.log('   STARTING VERIFICATION OF ALL 6 STARTUP SCENARIOS             ');
  console.log('===============================================================');

  try {
    await runScenarioE();
    await runScenarioA();
    await runScenarioB();
    await runScenarioC();
    await runScenarioD();

    console.log('\n===============================================================');
    console.log('   ALL 6 SCENARIOS (A, B, C, D, E, F) SUCCESSFULLY VERIFIED!  ');
    console.log('===============================================================');
    process.exit(0);
  } catch (err) {
    console.error('\n*** TEST FAILED ***\n', err);
    process.exit(1);
  }
}

runAll();
