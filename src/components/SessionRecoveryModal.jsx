import { Play, RotateCcw, ListVideo } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { formatPlaybackTime } from '../utils/youtube';

/**
 * Recovery prompt shown on browser refresh or application reopen when a saved
 * playlist session exists. Never starts playback automatically without user action.
 */
export function SessionRecoveryModal({
  savedState,
  onResume,
  onStartFromBeginning,
  onDismiss,
}) {
  if (!savedState || savedState.mode !== 'playlist' || !savedState.playlistId) {
    return null;
  }

  const videoNumber = (savedState.currentPlaylistIndex ?? 0) + 1;
  const formattedTime = formatPlaybackTime(savedState.currentTime || 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[3px]"
      onClick={onDismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="recovery-modal-heading"
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-modal w-full max-w-md rounded-[26px] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-11 h-11 rounded-full bg-blue-400/18 border border-blue-200/35 text-blue-200 flex items-center justify-center mb-4 shadow-inner shadow-white/15">
          <ListVideo className="w-5 h-5" />
        </div>

        <h2
          id="recovery-modal-heading"
          className="text-lg font-semibold text-white mb-2"
        >
          Continue where you left off?
        </h2>

        <p className="text-sm text-zinc-200/85 mb-6 leading-relaxed">
          Saved playlist at <span className="text-white font-medium">Video {videoNumber}</span>{' '}
          ({formattedTime}).
        </p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="liquid-glass-blue w-full h-11 px-5 rounded-full text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume</span>
          </button>

          <button
            type="button"
            onClick={onStartFromBeginning}
            className="liquid-glass-btn w-full h-11 px-5 rounded-full text-zinc-100 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Start from Beginning</span>
          </button>

          <button
            type="button"
            onClick={onDismiss}
            className="h-10 px-4 rounded-full text-zinc-300 hover:text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
