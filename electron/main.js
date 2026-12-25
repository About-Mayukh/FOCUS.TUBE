import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { registerUpdaterHandlers } from './updater.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

let mainWindow = null;
let loopbackServer = null;
let appOrigin = null;

/**
 * Serves the built production `dist/` directory from a local 127.0.0.1 loopback server
 * so YouTube's official IFrame Player API receives a valid HTTP Origin/Referer
 * without weakening Electron Chromium security.
 */
function startLoopbackServer() {
  if (loopbackServer) {
    const addr = loopbackServer.address();
    return Promise.resolve(`http://127.0.0.1:${addr.port}`);
  }

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        let relPath = decodeURIComponent(reqUrl.pathname || '/');
        if (relPath === '/' || relPath === '') {
          relPath = '/index.html';
        }

        const safeRel = relPath.replace(/^\/+/, '');
        let filePath = path.resolve(DIST_DIR, safeRel);

        // Guard strictly against path traversal outside dist/
        if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }

        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          // SPA fallback only for non-asset routes
          if (path.extname(safeRel)) {
            res.writeHead(404);
            res.end('Not Found');
            return;
          }
          filePath = path.join(DIST_DIR, 'index.html');
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
        });
        fs.createReadStream(filePath).pipe(res);
      } catch {
        res.writeHead(500);
        res.end('Internal Server Error');
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      loopbackServer = server;
      const addr = server.address();
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });
}

function stopLoopbackServer() {
  if (loopbackServer) {
    try {
      loopbackServer.close();
    } catch {
      // Ignore shutdown close errors
    }
    loopbackServer = null;
  }
}

function isAllowedExternalHttpsUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function resolveStartUrl() {
  const envUrl = process.env.ELECTRON_START_URL;
  if (envUrl && !app.isPackaged) {
    const parsed = new URL(envUrl);
    appOrigin = parsed.origin;
    return envUrl;
  }

  const loopbackUrl = await startLoopbackServer();
  appOrigin = loopbackUrl;
  return loopbackUrl;
}

async function createMainWindow() {
  const startUrl = await resolveStartUrl();
  const iconPath = path.resolve(__dirname, '..', 'build', 'icons', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 360,
    minHeight: 600,
    title: 'FOCUS.TUBE',
    backgroundColor: '#080808',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
    },
  });

  // Open only verified external HTTPS links in the user's default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalHttpsUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Prevent main frame navigation away from the local app origin
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const targetOrigin = new URL(targetUrl).origin;
      if (targetOrigin !== appOrigin) {
        event.preventDefault();
        if (isAllowedExternalHttpsUrl(targetUrl)) {
          shell.openExternal(targetUrl);
        }
      }
    } catch {
      event.preventDefault();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(startUrl);
  return mainWindow;
}

function registerAppIpc() {
  ipcMain.handle('focustube:get-app-info', () => ({
    name: 'FOCUS.TUBE',
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    isPackaged: app.isPackaged,
  }));
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    registerAppIpc();
    registerUpdaterHandlers(() => mainWindow);
    await createMainWindow();

    // Smoke-test exit flag for automated startup verification
    if (process.env.FOCUSTUBE_SMOKE_EXIT === '1') {
      setTimeout(() => app.quit(), 800);
    }

    app.on('activate', async () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        await createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('will-quit', () => {
    stopLoopbackServer();
  });
}
