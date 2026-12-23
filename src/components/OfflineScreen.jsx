import { RefreshCw } from 'lucide-react';

/**
 * Full-screen pure black disconnection screen shown when browser loses internet access.
 * Remains visible after reconnection until the user explicitly clicks Retry so playback
 * never restarts unexpectedly.
 */
export function OfflineScreen({ visible, isOnline, onRetry }) {
  if (!visible) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="offline-heading"
      className="fixed inset-0 z-[60] bg-black flex flex-col items-center justify-center px-6 text-center select-none"
    >
      <div className="text-6xl sm:text-7xl mb-6" aria-hidden="true">
        😭
      </div>

      <h1
        id="offline-heading"
        className="text-2xl sm:text-4xl font-semibold tracking-tight text-white mb-3"
      >
        Oops! No Internet!
      </h1>

      <p className="text-sm sm:text-base text-zinc-300 max-w-md mb-4">
        please don&apos;t tell me you don&apos;t have internet connection
      </p>

      <p className="text-xs sm:text-sm text-zinc-500 mb-8">
        {isOnline
          ? 'Internet connection restored. Click Retry to restore playback.'
          : 'Waiting for your connection...'}
      </p>

      {isOnline && (
        <button
          type="button"
          onClick={onRetry}
          className="h-11 px-6 rounded-xl bg-blue-500/90 hover:bg-blue-500 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
