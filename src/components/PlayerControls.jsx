import {
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  Headphones,
  Link2,
  ListMusic,
  LogOut,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { MAX_QUEUE_SIZE } from '../utils/youtube';

/**
 * Minimal Liquid Glass external controls positioned outside the embedded YouTube player.
 * Never overlaps YouTube's official player controls.
 */
export function PlayerControls({
  isFullscreen,
  fullscreenSupported,
  isListenerMode,
  isQueueOpen,
  queueCount = 0,
  playlistMode,
  copied,
  isChangeOpen,
  isBagSaved = false,
  onSaveToBag,
  onToggleFullscreen,
  onToggleChangeVideo,
  onCopyLink,
  onBackHome,
  onToggleListenerMode,
  onToggleQueue,
  onExitPlaylist,
}) {
  return (
    <div className="w-full max-w-[1400px] mx-auto mt-3.5 px-1 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onBackHome}
          onPointerMove={handleLiquidPointerMove}
          onPointerLeave={handleLiquidPointerLeave}
          aria-label="Back to home"
          className="liquid-glass-btn h-10 px-4 rounded-full text-zinc-100 hover:text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 touch-manipulation cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-zinc-300" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={onToggleChangeVideo}
          onPointerMove={handleLiquidPointerMove}
          onPointerLeave={handleLiquidPointerLeave}
          aria-expanded={isChangeOpen}
          aria-label="Change video"
          className={`liquid-glass-btn h-10 px-4 rounded-full text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer ${
            isChangeOpen ? 'border-blue-200/40 text-white' : 'text-zinc-100 hover:text-white'
          }`}
        >
          <Link2 className="w-4 h-4 text-zinc-300" />
          <span>Change Video</span>
        </button>

        <button
          type="button"
          onClick={onCopyLink}
          onPointerMove={handleLiquidPointerMove}
          onPointerLeave={handleLiquidPointerLeave}
          aria-label="Copy current video link"
          className="liquid-glass-btn h-10 px-4 rounded-full text-zinc-100 hover:text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-emerald-300" />
              <span className="text-emerald-200">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 text-zinc-300" />
              <span>Copy Link</span>
            </>
          )}
        </button>

        {typeof onSaveToBag === 'function' && (
          <button
            type="button"
            onClick={onSaveToBag}
            onPointerMove={handleLiquidPointerMove}
            onPointerLeave={handleLiquidPointerLeave}
            aria-label={isBagSaved ? 'Video saved in Bag' : 'Save video to Bag'}
            className={`liquid-glass-btn h-10 px-4 rounded-full text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer ${
              isBagSaved ? 'border-blue-200/40 text-blue-100' : 'text-zinc-100 hover:text-white'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isBagSaved ? 'text-blue-200 fill-blue-300/30' : 'text-zinc-300'}`} />
            <span>{isBagSaved ? 'In Bag' : 'Save to Bag'}</span>
          </button>
        )}

        {playlistMode && (
          <button
            type="button"
            onClick={onExitPlaylist}
            aria-label="Exit Playlist"
            className="liquid-glass-btn h-10 px-4 rounded-full border-rose-300/35 bg-rose-500/15 text-rose-100 text-xs sm:text-sm font-medium inline-flex items-center gap-2 touch-manipulation cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-rose-200" />
            <span>Exit Playlist</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleQueue}
          onPointerMove={handleLiquidPointerMove}
          onPointerLeave={handleLiquidPointerLeave}
          aria-expanded={isQueueOpen}
          aria-label="Toggle Next Play Queue"
          className={`liquid-glass-btn h-10 px-4 rounded-full text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer ${
            isQueueOpen ? 'border-blue-200/40 text-white' : 'text-zinc-100 hover:text-white'
          }`}
        >
          <ListMusic className="w-4 h-4 text-blue-200" />
          <span>Queue</span>
          <span className="text-xs text-zinc-300 tabular-nums">
            {queueCount}/{MAX_QUEUE_SIZE}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleListenerMode}
          onPointerMove={handleLiquidPointerMove}
          onPointerLeave={handleLiquidPointerLeave}
          aria-pressed={isListenerMode}
          aria-label="Listener Mode"
          className={`h-10 px-4 rounded-full text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer ${
            isListenerMode
              ? 'liquid-glass-blue text-white'
              : 'liquid-glass-btn text-zinc-100 hover:text-white'
          }`}
        >
          <Headphones className="w-4 h-4 text-blue-200" />
          <span>Listener Mode</span>
        </button>

        {fullscreenSupported && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            onPointerMove={handleLiquidPointerMove}
            onPointerLeave={handleLiquidPointerLeave}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="liquid-glass-btn h-10 px-4 rounded-full text-zinc-100 hover:text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-4 h-4 text-zinc-300" />
                <span>Exit Fullscreen</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4 text-zinc-300" />
                <span>Fullscreen</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
