import { SkipForward } from 'lucide-react';
import { formatPlaybackTime } from '../utils/youtube';

/**
 * Pure black cinema advertisement screen for authorized first-party playback.
 * Synchronizes countdown digits strictly with the authorized provider's remainingSeconds
 * and only enables skipping when the provider emits its skip-enabled event.
 *
 * Never used to hide, replace, or simulate YouTube advertisements.
 */
export function AuthorizedAdScreen({ adState, onSkip }) {
  if (!adState?.isActive) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Authorized advertisement"
      className="absolute inset-0 z-20 bg-black flex flex-col items-center justify-center px-6 text-center select-none transition-opacity duration-300"
    >
      <span className="text-[11px] uppercase tracking-[0.26em] text-zinc-400 font-medium mb-4">
        Advertisement
      </span>

      <div
        aria-live="polite"
        data-testid="authorized-ad-countdown"
        className="text-5xl sm:text-7xl font-light tracking-tight text-white tabular-nums mb-3"
      >
        {formatPlaybackTime(adState.remainingSeconds)}
      </div>

      <p className="text-xs sm:text-sm text-zinc-500 mb-8">
        Your video will resume automatically when this finishes.
      </p>

      {adState.skippable && (
        <button
          type="button"
          disabled={!adState.skipEnabled}
          onClick={onSkip}
          className={`h-11 px-5 rounded-xl border text-sm font-medium inline-flex items-center gap-2 transition-all ${
            adState.skipEnabled
              ? 'bg-zinc-900 hover:bg-zinc-800 border-zinc-600 text-white cursor-pointer'
              : 'bg-zinc-950 border-zinc-800/70 text-zinc-500 cursor-not-allowed opacity-70'
          }`}
        >
          <span>{adState.skipEnabled ? 'Skip Ad' : 'Skip available soon'}</span>
          <SkipForward className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
