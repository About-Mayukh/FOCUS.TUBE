import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCw,
  Sparkles,
  X,
} from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { getDesktopBridge } from '../utils/platform';

function formatDownloadRate(bytesPerSecond) {
  if (!bytesPerSecond || bytesPerSecond <= 0) return '';
  if (bytesPerSecond >= 1024 * 1024) {
    return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`;
  }
  return `${Math.round(bytesPerSecond / 1024)} KB/s`;
}

function getPlatformLabel(platform) {
  if (platform === 'darwin') return 'macOS';
  if (platform === 'win32') return 'Windows';
  return 'Desktop';
}

/**
 * Liquid Glass Manual Update Centre shown strictly inside the Electron desktop app.
 * Uses explicit user actions for checking, downloading, and restarting to install updates.
 */
export function UpdateCentreModal({ isOpen, onClose, onStatusChange }) {
  const bridge = getDesktopBridge();
  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;
  const lastOperationRef = useRef('check');
  const [appInfo, setAppInfo] = useState(null);
  const [updaterState, setUpdaterState] = useState({
    status: 'idle',
    currentVersion: '1.0.0',
    availableVersion: null,
    releaseNotes: null,
    progress: 0,
    bytesPerSecond: 0,
    error: null,
    isPackaged: false,
    platform: bridge?.platform || 'desktop',
  });

  useEffect(() => {
    if (!bridge) return undefined;

    let mounted = true;
    bridge
      .getAppInfo?.()
      .then((info) => {
        if (mounted && info) setAppInfo(info);
      })
      .catch(() => {});

    bridge
      .getUpdaterState?.()
      .then((initial) => {
        if (mounted && initial) {
          setUpdaterState(initial);
          onStatusChangeRef.current?.(initial);
        }
      })
      .catch(() => {});

    const unsubscribe = bridge.onUpdaterStatus?.((nextState) => {
      if (!mounted || !nextState) return;
      setUpdaterState(nextState);
      onStatusChangeRef.current?.(nextState);
    });

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [bridge]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleCheck = useCallback(async () => {
    if (!bridge?.checkForUpdates) return;
    lastOperationRef.current = 'check';
    try {
      const next = await bridge.checkForUpdates();
      if (next) {
        setUpdaterState(next);
        onStatusChangeRef.current?.(next);
      }
    } catch (err) {
      setUpdaterState((prev) => ({
        ...prev,
        status: 'error',
        error: err?.message || 'Unable to check for updates.',
      }));
    }
  }, [bridge]);

  const handleDownload = useCallback(async () => {
    if (!bridge?.downloadUpdate) return;
    lastOperationRef.current = 'download';
    try {
      const next = await bridge.downloadUpdate();
      if (next) {
        setUpdaterState(next);
        onStatusChangeRef.current?.(next);
      }
    } catch (err) {
      setUpdaterState((prev) => ({
        ...prev,
        status: 'error',
        error: err?.message || 'Unable to download update.',
      }));
    }
  }, [bridge]);

  const handleRestartToInstall = useCallback(async () => {
    if (!bridge?.installUpdate) return;
    try {
      await bridge.installUpdate();
    } catch (err) {
      setUpdaterState((prev) => ({
        ...prev,
        status: 'error',
        error: err?.message || 'Unable to restart and install update.',
      }));
    }
  }, [bridge]);

  if (!isOpen || !bridge) return null;

  const currentVersion = appInfo?.version || updaterState.currentVersion || '1.0.0';
  const platformLabel = getPlatformLabel(appInfo?.platform || updaterState.platform);
  const { status, availableVersion, releaseNotes, progress, bytesPerSecond, error } = updaterState;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-centre-heading"
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-modal w-full max-w-md rounded-[26px] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-blue-400/15 border border-blue-200/30 text-blue-200 inline-flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h2 id="update-centre-heading" className="text-base sm:text-lg font-semibold text-white">
                Update Centre
              </h2>
              <p className="text-xs text-zinc-300/75">FOCUS.TUBE Desktop · {platformLabel}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Update Centre"
            className="liquid-glass-circle w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-200 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-3 flex items-center justify-between">
            <div>
              <p className="text-xs text-zinc-400">Current installed version</p>
              <p className="text-sm font-semibold text-white tabular-nums">v{currentVersion}</p>
            </div>
            {availableVersion && (
              <div className="text-right">
                <p className="text-xs text-blue-200">Available version</p>
                <p className="text-sm font-semibold text-blue-100 tabular-nums">
                  v{availableVersion}
                </p>
              </div>
            )}
          </div>

          {status === 'up-to-date' && (
            <div
              role="status"
              className="rounded-2xl border border-emerald-300/25 bg-emerald-500/12 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-100"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>You are on the latest available version (v{currentVersion}).</span>
            </div>
          )}

          {status === 'available' && (
            <div className="rounded-2xl border border-blue-300/25 bg-blue-500/12 px-4 py-3 text-xs sm:text-sm text-blue-100 space-y-1.5">
              <p className="font-medium">Update v{availableVersion} is available.</p>
              {releaseNotes && (
                <p className="text-xs text-blue-100/80 whitespace-pre-line line-clamp-4">
                  {releaseNotes}
                </p>
              )}
            </div>
          )}

          {status === 'downloading' && (
            <div className="rounded-2xl border border-blue-300/25 bg-blue-500/10 px-4 py-3 space-y-2">
              <div className="flex items-center justify-between text-xs text-blue-100">
                <span>Downloading update…</span>
                <span className="tabular-nums">
                  {progress}%
                  {bytesPerSecond > 0 ? ` · ${formatDownloadRate(bytesPerSecond)}` : ''}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  role="progressbar"
                  aria-valuenow={progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-full rounded-full bg-blue-400 transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {status === 'downloaded' && (
            <div
              role="status"
              className="rounded-2xl border border-emerald-300/30 bg-emerald-500/15 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-100"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>
                Update v{availableVersion || currentVersion} downloaded and ready to install.
              </span>
            </div>
          )}

          {status === 'error' && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-300/30 bg-rose-500/15 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-100"
            >
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <span>{error || 'Unable to check for updates right now.'}</span>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
            {(status === 'idle' || status === 'up-to-date' || status === 'checking') && (
              <button
                type="button"
                disabled={status === 'checking'}
                onClick={handleCheck}
                className="liquid-glass-blue h-10 px-5 rounded-full text-sm font-medium text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${status === 'checking' ? 'animate-spin' : ''}`} />
                <span>{status === 'checking' ? 'Checking…' : 'Check for Updates'}</span>
              </button>
            )}

            {status === 'available' && (
              <button
                type="button"
                onClick={handleDownload}
                className="liquid-glass-blue h-10 px-5 rounded-full text-sm font-medium text-white inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Update</span>
              </button>
            )}

            {status === 'downloaded' && (
              <button
                type="button"
                onClick={handleRestartToInstall}
                className="liquid-glass-blue h-10 px-5 rounded-full text-sm font-medium text-white inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
                <span>Restart to Install</span>
              </button>
            )}

            {status === 'error' && (
              <button
                type="button"
                onClick={
                  lastOperationRef.current === 'download' && availableVersion
                    ? handleDownload
                    : handleCheck
                }
                className="liquid-glass-blue h-10 px-5 rounded-full text-sm font-medium text-white inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
