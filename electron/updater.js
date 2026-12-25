import { app, ipcMain } from 'electron';
import updaterPkg from 'electron-updater';

const { autoUpdater } = updaterPkg;

let registered = false;

/**
 * Configures manual-only electron-updater integration with GitHub Releases.
 * Never downloads or installs updates automatically without explicit user confirmation.
 *
 * @param {() => import('electron').BrowserWindow | null} getWindow
 */
export function registerUpdaterHandlers(getWindow) {
  if (registered) return;
  registered = true;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = false;

  let state = {
    status: 'idle', // 'idle' | 'checking' | 'available' | 'up-to-date' | 'downloading' | 'downloaded' | 'error'
    currentVersion: app.getVersion(),
    availableVersion: null,
    releaseNotes: null,
    releaseDate: null,
    progress: 0,
    bytesPerSecond: 0,
    error: null,
    isPackaged: app.isPackaged,
    platform: process.platform,
  };

  const broadcastState = (patch) => {
    state = { ...state, ...patch };
    const win = getWindow?.();
    if (win && !win.isDestroyed()) {
      win.webContents.send('focustube:updater-status', state);
    }
    return state;
  };

  autoUpdater.on('checking-for-update', () => {
    broadcastState({
      status: 'checking',
      error: null,
      progress: 0,
    });
  });

  autoUpdater.on('update-available', (info) => {
    const notes = Array.isArray(info?.releaseNotes)
      ? info.releaseNotes.map((n) => n?.note || '').filter(Boolean).join('\n')
      : typeof info?.releaseNotes === 'string'
        ? info.releaseNotes
        : null;

    broadcastState({
      status: 'available',
      availableVersion: info?.version || null,
      releaseNotes: notes,
      releaseDate: info?.releaseDate || null,
      progress: 0,
      error: null,
    });
  });

  autoUpdater.on('update-not-available', () => {
    broadcastState({
      status: 'up-to-date',
      availableVersion: null,
      progress: 0,
      error: null,
    });
  });

  autoUpdater.on('download-progress', (progressObj) => {
    broadcastState({
      status: 'downloading',
      progress: Math.max(0, Math.min(100, Math.round(progressObj?.percent || 0))),
      bytesPerSecond: progressObj?.bytesPerSecond || 0,
      error: null,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    broadcastState({
      status: 'downloaded',
      availableVersion: info?.version || state.availableVersion,
      progress: 100,
      bytesPerSecond: 0,
      error: null,
    });
  });

  autoUpdater.on('error', (err) => {
    broadcastState({
      status: 'error',
      bytesPerSecond: 0,
      error: err?.message || 'Unable to complete update operation.',
    });
  });

  ipcMain.handle('focustube:updater-get-state', () => state);

  ipcMain.handle('focustube:updater-check', async () => {
    if (!app.isPackaged) {
      return broadcastState({
        status: 'error',
        error:
          'Manual update checks connect to GitHub Releases only in packaged FOCUS.TUBE desktop builds.',
      });
    }

    try {
      broadcastState({ status: 'checking', error: null });
      await autoUpdater.checkForUpdates();
      return state;
    } catch (err) {
      return broadcastState({
        status: 'error',
        error: err?.message || 'Failed to check for updates.',
      });
    }
  });

  ipcMain.handle('focustube:updater-download', async () => {
    if (!app.isPackaged) {
      return broadcastState({
        status: 'error',
        error: 'Update downloads are only available in packaged desktop builds.',
      });
    }

    if (state.status !== 'available' && state.status !== 'error') {
      return state;
    }

    try {
      broadcastState({ status: 'downloading', progress: 0, error: null });
      await autoUpdater.downloadUpdate();
      return state;
    } catch (err) {
      return broadcastState({
        status: 'error',
        error: err?.message || 'Failed to download update.',
      });
    }
  });

  ipcMain.handle('focustube:updater-install', () => {
    if (!app.isPackaged || state.status !== 'downloaded') {
      return { ok: false, state };
    }

    // Defer slightly so IPC call returns cleanly before quitting to install
    setTimeout(() => {
      autoUpdater.quitAndInstall(false, true);
    }, 150);

    return { ok: true, state };
  });
}
