import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DEV_URL = 'http://127.0.0.1:5173';

function isServerUp(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isServerUp(url)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

const alreadyRunning = await isServerUp(DEV_URL);
let viteProc = null;

if (!alreadyRunning) {
  viteProc = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'],
    { cwd: ROOT_DIR, stdio: 'inherit' }
  );

  const ready = await waitForServer(DEV_URL);
  if (!ready) {
    viteProc.kill();
    console.error('Timed out waiting for Vite dev server on', DEV_URL);
    process.exit(1);
  }
}

const electronBin = path.join(
  ROOT_DIR,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'electron.cmd' : 'electron'
);

const electronProc = spawn(electronBin, ['.'], {
  cwd: ROOT_DIR,
  stdio: 'inherit',
  env: {
    ...process.env,
    ELECTRON_START_URL: DEV_URL,
  },
});

const cleanup = () => {
  if (viteProc && !viteProc.killed) {
    viteProc.kill();
  }
};

electronProc.on('close', (code) => {
  cleanup();
  process.exit(code ?? 0);
});

process.on('SIGINT', () => {
  electronProc.kill('SIGINT');
  cleanup();
});

process.on('SIGTERM', () => {
  electronProc.kill('SIGTERM');
  cleanup();
});
