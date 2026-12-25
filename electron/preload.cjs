const { contextBridge, ipcRenderer } = require('electron');

/**
 * Strict, sandboxed preload bridge exposing only allowlisted desktop capabilities.
 * Node.js APIs and raw ipcRenderer are never exposed to the React renderer.
 */
contextBridge.exposeInMainWorld('focusTubeDesktop', {
  isDesktop: true,
  platform: process.platform,
  arch: process.arch,
  getAppInfo: () => ipcRenderer.invoke('focustube:get-app-info'),
  getUpdaterState: () => ipcRenderer.invoke('focustube:updater-get-state'),
  checkForUpdates: () => ipcRenderer.invoke('focustube:updater-check'),
  downloadUpdate: () => ipcRenderer.invoke('focustube:updater-download'),
  installUpdate: () => ipcRenderer.invoke('focustube:updater-install'),
  onUpdaterStatus: (listener) => {
    if (typeof listener !== 'function') return () => {};
    const handler = (_event, payload) => listener(payload);
    ipcRenderer.on('focustube:updater-status', handler);
    return () => ipcRenderer.removeListener('focustube:updater-status', handler);
  },
});
