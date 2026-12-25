/**
 * Safe runtime detection for Electron desktop mode.
 * Returns false on GitHub Pages, Vercel, and standard web browsers so desktop-only
 * features (Update Centre, telemetry, etc.) never run on the public website.
 */
export function getDesktopBridge() {
  if (typeof window === 'undefined') return null;
  const bridge = window.focusTubeDesktop;
  if (!bridge || bridge.isDesktop !== true) return null;
  return bridge;
}

export function isElectron() {
  return getDesktopBridge() !== null;
}
