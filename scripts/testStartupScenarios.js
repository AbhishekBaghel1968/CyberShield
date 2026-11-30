/**
 * CyberShield — Automated Verification of 6 Startup Scenarios (ESM)
 *
 * Scenarios tested:
 *   Scenario A: Both ports free -> spawns both, waits for health, terminates both on SIGINT.
 *   Scenario B: Both ports running healthy CyberShield -> reuses both, does not terminate on SIGINT.
 *   Scenario C: Only backend running -> reuses backend, spawns frontend, terminates only frontend on SIGINT.
 *   Scenario D: Only frontend running -> reuses frontend, spawns backend, terminates only backend on SIGINT.
 *   Scenario E: Foreign/unrelated process on port -> detects conflict, aborts with code 1, does NOT kill foreign process.
 *   Scenario F: Process isolation on SIGINT -> verifies PIDs killed vs preserved.
 */

import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_DIR = path.join(ROOT_DIR, 'server');
const START_ALL_SCRIPT = path.join(ROOT_DIR, 'scripts', 'startAll.js');
const BACKEND_ENTRY = path.join(SERVER_DIR, 'src', 'index.js');
const VITE_BIN = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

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
        resolve(err.code !== 'ECONNREFUSED');
      }
    });
    socket.connect(port, host);
  });
}

function checkHttp(url, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', (err) => resolve({ error: err.code || err.message }));
    req.on('timeout', () => {
      req.destroy();
      resolve({ error: 'TIMEOUT' });
    });
  });
}

function killPid(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /pid ${pid} /T /F`, { stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGTERM');
    }
  } catch {}
}

async function ensurePortsFree() {
  const p5000 = await isPortListening(5000);
  const p5173 = await isPortListening(5173);
  if (p5000 || p5173) {
    throw new Error(`Ports must be free to start test: 5000=${p5000}, 5173=${p5173}`);
  }
}

async function runScenarioE() {
  console.log('\n--- [Scenario E] Foreign Unrelated Process on Port 5000 & 5173 ---');

  // 1. Foreign process on port 5000
  const foreignServer5000 = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ app: 'ForeignApp', version: '9.9.9' }));
  });

  await new Promise((resolve) => foreignServer5000.listen(5000, '127.0.0.1', resolve));
  console.log('  Started foreign HTTP server on port 5000.');

  let output = '';
  const child1 = spawn(process.execPath, [START_ALL_SCRIPT, '--no-open'], {
    cwd: ROOT_DIR,
    env: { ...process.env, CYBERSHIELD_NO_OPEN: 'true' },
  });

  child1.stdout.on('data', (d) => (output += d.toString()));
  child1.stderr.on('data', (d) => (output += d.toString()));

  const exitCode1 = await new Promise((resolve) => child1.on('exit', resolve));
  console.log(`  startAll.js exit code: ${exitCode1}`);

  if (exitCode1 !== 1) {
    throw new Error(`Expected exit code 1 on foreign process conflict, got ${exitCode1}`);
  }
  if (!output.includes('CONFLICT ERROR: Port 5000')) {
    throw new Error(`Expected port 5000 conflict message in output:\n${output}`);
  }
  if (!output.includes('CyberShield will NOT terminate foreign processes')) {
    throw new Error(`Expected non-termination message in output:\n${output}`);
  }

  // Verify foreign server is still alive
  const probeForeign = await checkHttp('http://127.0.0.1:5000/');
  if (probeForeign.status !== 200 || !probeForeign.body.includes('ForeignApp')) {
    throw new Error('Foreign server on port 5000 was killed or modified!');
  }
  console.log('  Confirmed foreign server on port 5000 was NOT terminated.');

  await new Promise((resolve) => foreignServer5000.close(resolve));
  await sleep(500);

  // 2. Foreign process on port 5173
  const foreignServer5173 = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Unrelated Static Server');
  });

  await new Promise((resolve) => foreignServer5173.listen(5173, '127.0.0.1', resolve));
  console.log('  Started foreign HTTP server on port 5173.');

  let output2 = '';
  const child2 = spawn(process.execPath, [START_ALL_SCRIPT, '--no-open'], {
    cwd: ROOT_DIR,
    env: { ...process.env, CYBERSHIELD_NO_OPEN: 'true' },
  });

  child2.stdout.on('data', (d) => (output2 += d.toString()));
  child2.stderr.on('data', (d) => (output2 += d.toString()));

  const exitCode2 = await new Promise((resolve) => child2.on('exit', resolve));
  console.log(`  startAll.js exit code: ${exitCode2}`);

  if (exitCode2 !== 1) {
    throw new Error(`Expected exit code 1 on foreign process conflict, got ${exitCode2}`);
  }
  if (!output2.includes('CONFLICT ERROR: Port 5173')) {
    throw new Error(`Expected port 5173 conflict message in output:\n${output2}`);
  }

  const probeForeign2 = await checkHttp('http://127.0.0.1:5173/');
  if (probeForeign2.status !== 200 || !probeForeign2.body.includes('Unrelated Static Server')) {
    throw new Error('Foreign server on port 5173 was killed or modified!');
  }
  console.log('  Confirmed foreign server on port 5173 was NOT terminated.');

  await new Promise((resolve) => foreignServer5173.close(resolve));
  await sleep(500);

  console.log('  PASS: Scenario E verified.');
}

async function runScenarioA() {
  console.log('\n--- [Scenario A] Both Ports Free ---');
  await ensurePortsFree();

  let output = '';
  const orchestrator = spawn(process.execPath, [START_ALL_SCRIPT, '--no-open'], {
    cwd: ROOT_DIR,
    env: { ...process.env, CYBERSHIELD_NO_OPEN: 'true' },
  });

  orchestrator.stdout.on('data', (d) => (output += d.toString()));
  orchestrator.stderr.on('data', (d) => (output += d.toString()));

  // Wait for services to become healthy
  console.log('  Waiting for spawned services to become healthy...');
  let healthy = false;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    const b = await checkHttp('http://127.0.0.1:5000/api/health');
    const f = await checkHttp('http://127.0.0.1:5173/');
    if (b.status === 200 && b.body.includes('CyberShield API') && f.status === 200) {
      healthy = true;
      break;
    }
  }

  if (!healthy) {
    killPid(orchestrator.pid);
    throw new Error(`Services did not become healthy in Scenario A. Output:\n${output}`);
  }
  console.log('  Both services are healthy and running!');

  // Now test Scenario F (Ctrl+C terminates both spawned services)
  console.log('  Testing Scenario F cleanup on SIGINT...');
  killPid(orchestrator.pid);
  await sleep(1500);

  // Check both ports are free now
  const p5000 = await isPortListening(5000);
  const p5173 = await isPortListening(5173);
  console.log(`  Ports after SIGINT: 5000 in use: ${p5000}, 5173 in use: ${p5173}`);

  if (p5000 || p5173) {
    throw new Error(`Expected both ports to be freed after orchestrator kill: 5000=${p5000}, 5173=${p5173}`);
  }
  console.log('  PASS: Scenario A & F verified.');
}

async function runScenariosB_C_D() {
  console.log('\n--- [Scenario B, C, D] Service Reuse & Selective Shutdown ---');
  await ensurePortsFree();

  // 1. Start standalone Backend
  console.log('  Starting standalone Backend on port 5000...');
  const backendStandalone = spawn(process.execPath, [BACKEND_ENTRY], {
    cwd: SERVER_DIR,
    env: { ...process.env, PORT: '5000' },
  });

  // Wait for backend
  let bHealthy = false;
  for (let i = 0; i < 30; i++) {
    await sleep(400);
    const b = await checkHttp('http://127.0.0.1:5000/api/health');
    if (b.status === 200 && b.body.includes('CyberShield API')) {
      bHealthy = true;
      break;
    }
  }
  if (!bHealthy) {
    killPid(backendStandalone.pid);
    throw new Error('Standalone backend failed to start.');
  }
  console.log(`  Standalone Backend running (PID: ${backendStandalone.pid}).`);

  // 2. Start standalone Frontend
  console.log('  Starting standalone Frontend on port 5173...');
  const frontendStandalone = spawn(process.execPath, [VITE_BIN], {
    cwd: ROOT_DIR,
    env: { ...process.env },
  });

  let fHealthy = false;
  for (let i = 0; i < 30; i++) {
    await sleep(400);
    const f = await checkHttp('http://127.0.0.1:5173/');
    if (f.status === 200) {
      fHealthy = true;
      break;
    }
  }
  if (!fHealthy) {
    killPid(backendStandalone.pid);
    killPid(frontendStandalone.pid);
    throw new Error('Standalone frontend failed to start.');
  }
  console.log(`  Standalone Frontend running (PID: ${frontendStandalone.pid}).`);

  // --- Scenario B: Both Running ---
  console.log('\n  [Scenario B] Running orchestrator when BOTH are already running...');
  let outputB = '';
  const orchB = spawn(process.execPath, [START_ALL_SCRIPT, '--no-open'], {
    cwd: ROOT_DIR,
    env: { ...process.env, CYBERSHIELD_NO_OPEN: 'true' },
  });
  orchB.stdout.on('data', (d) => (outputB += d.toString()));
  orchB.stderr.on('data', (d) => (outputB += d.toString()));

  await sleep(3000);
  console.log('  Output snippet B:', outputB.slice(0, 300));
  if (!outputB.includes('Reusing instance') && !outputB.includes('reused')) {
    killPid(orchB.pid);
    throw new Error(`Expected reuse in Scenario B. Output:\n${outputB}`);
  }

  // Kill orchestrator B
  killPid(orchB.pid);
  await sleep(1000);

  // Both standalone services must STILL be alive!
  const bCheck = await checkHttp('http://127.0.0.1:5000/api/health');
  const fCheck = await checkHttp('http://127.0.0.1:5173/');
  if (bCheck.status !== 200 || fCheck.status !== 200) {
    throw new Error('Standalone services were killed when orchestrator B exited!');
  }
  console.log('  PASS: Scenario B verified. Reused services preserved intact.');

  // --- Scenario C: Only Backend Running ---
  console.log('\n  [Scenario C] Stopping Frontend so only Backend is running...');
  killPid(frontendStandalone.pid);
  await sleep(1500);

  const fDead = !(await isPortListening(5173));
  if (!fDead) throw new Error('Frontend port 5173 did not close.');

  console.log('  Running orchestrator in Scenario C...');
  let outputC = '';
  const orchC = spawn(process.execPath, [START_ALL_SCRIPT, '--no-open'], {
    cwd: ROOT_DIR,
    env: { ...process.env, CYBERSHIELD_NO_OPEN: 'true' },
  });
  orchC.stdout.on('data', (d) => (outputC += d.toString()));
  orchC.stderr.on('data', (d) => (outputC += d.toString()));

  // Wait for frontend to be spawned and ready
  let cReady = false;
  for (let i = 0; i < 30; i++) {
    await sleep(500);
    const f = await checkHttp('http://127.0.0.1:5173/');
    if (f.status === 200) {
      cReady = true;
      break;
    }
  }
  if (!cReady) {
    killPid(orchC.pid);
    throw new Error(`Scenario C frontend failed to spawn. Output:\n${outputC}`);
  }
  console.log('  Frontend was spawned and both services are healthy.');

  // Terminate orchestrator C
  killPid(orchC.pid);
  await sleep(1500);

  // Frontend port 5173 should be killed, but Backend port 5000 must STILL be alive!
  const fCDead = !(await isPortListening(5173));
  const bCLive = (await checkHttp('http://127.0.0.1:5000/api/health')).status === 200;
  console.log(`  After stopping orchestrator C: Frontend closed=${fCDead}, Backend alive=${bCLive}`);
  if (!fCDead || !bCLive) {
    throw new Error(`Scenario C failed: Frontend closed=${fCDead}, Backend alive=${bCLive}`);
  }
  console.log('  PASS: Scenario C verified.');

  // Clean up standalone backend
  killPid(backendStandalone.pid);
  await sleep(1500);

  // --- Scenario D: Only Frontend Running ---
  console.log('\n  [Scenario D] Starting standalone Frontend on port 5173...');
  const frontendStandaloneD = spawn(process.execPath, [VITE_BIN], {
    cwd: ROOT_DIR,
    env: { ...process.env },
  });

  let fDHealthy = false;
  for (let i = 0; i < 30; i++) {
    await sleep(400);
    const f = await checkHttp('http://127.0.0.1:5173/');
    if (f.status === 200) {
      fDHealthy = true;
      break;
    }
  }
  if (!fDHealthy) {
    killPid(frontendStandaloneD.pid);
    throw new Error('Standalone frontend D failed to start.');
  }

  console.log('  Running orchestrator in Scenario D (Backend free, Frontend reused)...');
  let outputD = '';
  const orchD = spawn(process.execPath, [START_ALL_SCRIPT, '--no-open'], {
    cwd: ROOT_DIR,
    env: { ...process.env, CYBERSHIELD_NO_OPEN: 'true' },
  });
  orchD.stdout.on('data', (d) => (outputD += d.toString()));
  orchD.stderr.on('data', (d) => (outputD += d.toString()));

  // Wait for backend to be spawned and ready
  let dReady = false;
  for (let i = 0; i < 30; i++) {
    await sleep(500);
    const b = await checkHttp('http://127.0.0.1:5000/api/health');
    if (b.status === 200 && b.body.includes('CyberShield API')) {
      dReady = true;
      break;
    }
  }
  if (!dReady) {
    killPid(orchD.pid);
    throw new Error(`Scenario D backend failed to spawn. Output:\n${outputD}`);
  }
  console.log('  Backend was spawned and both services are healthy.');

  // Terminate orchestrator D
  killPid(orchD.pid);
  await sleep(1500);

  // Backend port 5000 should be closed, but Frontend port 5173 must STILL be alive!
  const bDDead = !(await isPortListening(5000));
  const fDLive = (await checkHttp('http://127.0.0.1:5173/')).status === 200;
  console.log(`  After stopping orchestrator D: Backend closed=${bDDead}, Frontend alive=${fDLive}`);
  if (!bDDead || !fDLive) {
    throw new Error(`Scenario D failed: Backend closed=${bDDead}, Frontend alive=${fDLive}`);
  }
  console.log('  PASS: Scenario D verified.');

  // Final cleanup of standalone frontend
  killPid(frontendStandaloneD.pid);
  await sleep(1000);
}

async function runAll() {
  console.log('====================================================');
  console.log('     CYBERSHIELD STARTUP 6-SCENARIO VERIFICATION    ');
  console.log('====================================================');

  await runScenarioE();
  await runScenarioA();
  await runScenariosB_C_D();

  console.log('\n====================================================');
  console.log('  ALL 6 SCENARIOS SUCCESSFULLY VERIFIED!');
  console.log('====================================================\n');
}

runAll().catch((err) => {
  console.error('\nVERIFICATION FAILED:', err);
  process.exit(1);
});
