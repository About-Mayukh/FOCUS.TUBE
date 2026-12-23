import { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  Headphones,
  ListMusic,
  LogOut,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { YT_STATE } from '../hooks/useYouTubePlayer';
import { MAX_QUEUE_SIZE, formatPlaybackTime } from '../utils/youtube';
import { NextPlayQueue } from './NextPlayQueue';
import { PlaylistPanel } from './PlaylistPanel';
import { FocusTubeLogo } from './FocusTubeLogo';

// Deterministic bar heights & animation timings for a natural ambient waveform.
const WAVEFORM_BARS = [
  { height: 28, duration: '1.15s', delay: '0.00s' },
  { height: 46, duration: '0.95s', delay: '0.12s' },
  { height: 68, duration: '1.30s', delay: '0.24s' },
  { height: 42, duration: '1.05s', delay: '0.08s' },
  { height: 84, duration: '1.40s', delay: '0.32s' },
  { height: 58, duration: '0.90s', delay: '0.18s' },
  { height: 92, duration: '1.22s', delay: '0.40s' },
  { height: 50, duration: '1.10s', delay: '0.15s' },
  { height: 76, duration: '1.35s', delay: '0.28s' },
  { height: 96, duration: '1.00s', delay: '0.05s' },
  { height: 64, duration: '1.25s', delay: '0.36s' },
  { height: 88, duration: '0.92s', delay: '0.22s' },
  { height: 54, duration: '1.18s', delay: '0.45s' },
  { height: 78, duration: '1.08s', delay: '0.10s' },
  { height: 94, duration: '1.28s', delay: '0.30s' },
  { height: 60, duration: '0.98s', delay: '0.20s' },
  { height: 82, duration: '1.32s', delay: '0.38s' },
  { height: 44, duration: '1.12s', delay: '0.14s' },
  { height: 70, duration: '1.02s', delay: '0.26s' },
  { height: 38, duration: '1.20s', delay: '0.42s' },
  { height: 56, duration: '0.94s', delay: '0.16s' },
  { height: 32, duration: '1.26s', delay: '0.34s' },
];

const FALLBACK_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];

function getAudioStatusLabel(playerState) {
  switch (playerState) {
    case YT_STATE.PLAYING:
      return 'Audio playing';
    case YT_STATE.PAUSED:
      return 'Paused';
    case YT_STATE.BUFFERING:
      return 'Buffering…';
    case YT_STATE.ENDED:
      return 'Playback ended';
    default:
      return 'Ready';
  }
}

/**
 * Pure black distraction-free Listener Mode overlay.
 * Hides the video surface while keeping the underlying YouTube player mounted
 * and playing audio uninterrupted at the exact same playback position.
 * Also supports Next Play Queue management and Playlist Mode status.
 */
export function ListenerModeScreen({
  activeVideoId,
  activeVideoTitle,
  isLiveStream = false,
  playlistMode,
  playlistVideoIds = [],
  playlistIndex = 0,
  playlistItemMetadata = {},
  onSelectPlaylistVideoAt,
  queue = [],
  queueComplete = false,
  playerState,
  currentTime,
  duration,
  volume,
  isMuted,
  playbackRate,
  availableRates,
  isFullscreen,
  fullscreenSupported,
  onTogglePlayPause,
  onVolumeChange,
  onToggleMute,
  onPlaybackRateChange,
  onToggleFullscreen,
  onExitListenerMode,
  onAddToQueue,
  onRemoveFromQueue,
  onClearQueue,
  onExitPlaylist,
  onBackHome,
}) {
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const isPlaying = playerState === YT_STATE.PLAYING;
  const isBuffering = playerState === YT_STATE.BUFFERING;
  const statusLabel = getAudioStatusLabel(playerState);
  const rates =
    Array.isArray(availableRates) && availableRates.length > 0 ? availableRates : FALLBACK_RATES;

  return (
    <div
      role="region"
      aria-label="Listener Mode"
      className="fixed inset-0 z-30 bg-black flex flex-col justify-between px-4 sm:px-8 py-5 sm:py-7 overflow-y-auto overflow-x-hidden select-none"
    >
      {/* Subtle top header */}
      <div className="w-full max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-zinc-500">
          <FocusTubeLogo className="w-6 h-6 opacity-80 shrink-0" />
          <Headphones className="w-3.5 h-3.5 text-blue-400/75" />
          <span className="text-xs font-medium tracking-wide text-zinc-400">
            FOCUS.TUBE · Listener Mode
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Back to home"
              className="h-10 px-3 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 hover:text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors touch-manipulation cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-zinc-400" />
              <span>Home</span>
            </button>
          )}

          {playlistMode && onExitPlaylist && (
            <button
              type="button"
              onClick={onExitPlaylist}
              aria-label="Exit Playlist"
              className="h-10 px-3 rounded-xl bg-rose-950/40 hover:bg-rose-950/70 border border-rose-900/60 text-rose-200 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors touch-manipulation cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-rose-400" />
              <span>Exit Playlist</span>
            </button>
          )}

          {(playlistMode || onAddToQueue) && (
            <button
              type="button"
              onClick={() => setShowQueueDrawer((prev) => !prev)}
              aria-expanded={showQueueDrawer}
              aria-label={playlistMode ? 'Toggle Listener Mode Playlist' : 'Toggle Listener Mode Queue'}
              className={`h-10 px-3 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                showQueueDrawer
                  ? 'bg-zinc-800 border-zinc-700 text-white'
                  : 'bg-zinc-900/80 hover:bg-zinc-800 border-zinc-800 text-zinc-200'
              }`}
            >
              <ListMusic className="w-4 h-4 text-blue-400" />
              <span>
                {playlistMode
                  ? `Playlist (${playlistVideoIds.length > 0 ? `${playlistIndex + 1}/${playlistVideoIds.length}` : '0'})`
                  : `Queue (${queue.length}/${MAX_QUEUE_SIZE})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onExitListenerMode}
            aria-label="Exit Listener Mode"
            className="h-10 px-3.5 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 hover:text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4 text-zinc-400" />
            <span>Exit Listener Mode</span>
          </button>
        </div>
      </div>

      {/* Centered ambient waveform and playback status */}
      <div className="flex-1 flex flex-col items-center justify-center my-6 text-center">
        <div
          aria-hidden="true"
          className="flex items-center justify-center gap-1 sm:gap-1.5 h-24 sm:h-32 mb-8 px-2"
        >
          {WAVEFORM_BARS.map((bar, index) => (
            <span
              key={index}
              className={`w-1 sm:w-1.5 rounded-full bg-zinc-200/85 waveform-bar ${
                isPlaying ? 'waveform-bar-active' : 'waveform-bar-idle'
              }`}
              style={{
                height: `${bar.height}%`,
                animationDuration: isPlaying ? bar.duration : undefined,
                animationDelay: isPlaying ? bar.delay : undefined,
              }}
            />
          ))}
        </div>

        <h2 className="text-lg sm:text-2xl font-medium tracking-tight text-zinc-100 mb-2">
          Listening to your lecture
        </h2>

        <div className="inline-flex items-center gap-2 text-xs sm:text-sm text-zinc-400 mb-3">
          <span
            className={`w-2 h-2 rounded-full ${
              isPlaying
                ? isLiveStream
                  ? 'bg-rose-500 animate-pulse'
                  : 'bg-blue-400 animate-pulse'
                : isBuffering
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-zinc-600'
            }`}
            aria-hidden="true"
          />
          <span>{statusLabel}</span>
          {isLiveStream && (
            <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-rose-950/70 border border-rose-800/60 text-rose-300">
              LIVE
            </span>
          )}
        </div>

        <div
          aria-label="Playback time"
          className="text-2xl sm:text-3xl font-light text-white tabular-nums tracking-tight mb-2"
        >
          {formatPlaybackTime(currentTime)}
          {(!isLiveStream || duration > 0) && (
            <>
              <span className="text-zinc-600 mx-1.5">/</span>
              <span className="text-zinc-400">{formatPlaybackTime(duration)}</span>
            </>
          )}
        </div>

        <p className="text-[11px] text-zinc-600 max-w-md px-2">
          Ambient visual wave synchronized to playback state (YouTube cross-origin audio cannot be sampled directly).
        </p>

        {showQueueDrawer && (playlistMode || onAddToQueue) && (
          <div className="w-full max-w-md mt-6 text-left">
            {playlistMode ? (
              <PlaylistPanel
                playlistId={playlistMode.playlistId}
                videoIds={playlistVideoIds}
                currentIndex={playlistIndex}
                metadataByVideoId={playlistItemMetadata}
                onSelectVideoAt={onSelectPlaylistVideoAt}
              />
            ) : (
              <NextPlayQueue
                activeVideoId={activeVideoId}
                activeVideoTitle={activeVideoTitle}
                playlistMode={playlistMode}
                queue={queue}
                queueComplete={queueComplete}
                onAddToQueue={onAddToQueue}
                onRemoveFromQueue={onRemoveFromQueue}
                onClearQueue={onClearQueue}
                compact
              />
            )}
          </div>
        )}
      </div>

      {/* Bottom touch-friendly audio controls */}
      <div className="w-full max-w-2xl mx-auto">
        <div className="rounded-2xl bg-[#0d0d0d] border border-zinc-800/80 p-3.5 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Play / Pause & Volume */}
          <div className="flex items-center gap-3 w-full sm:w-auto justify-center sm:justify-start">
            <button
              type="button"
              onClick={onTogglePlayPause}
              aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
              className="w-12 h-12 rounded-xl bg-zinc-100 hover:bg-white text-black inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            <div className="flex items-center gap-2.5 flex-1 sm:flex-initial max-w-[200px]">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
                className="w-10 h-10 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-zinc-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-zinc-200" />
                )}
              </button>

              <label htmlFor="listener-volume" className="sr-only">
                Volume
              </label>
              <input
                id="listener-volume"
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="cinema-slider w-24 sm:w-28"
              />
            </div>
          </div>

          {/* Playback Speed & Fullscreen */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-center sm:justify-end">
            <label htmlFor="listener-speed" className="text-xs text-zinc-500">
              Speed
            </label>
            <select
              id="listener-speed"
              aria-label="Playback speed"
              value={playbackRate}
              onChange={(e) => onPlaybackRateChange(Number(e.target.value))}
              className="h-10 px-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs sm:text-sm focus:outline-none focus:border-blue-500/70 cursor-pointer"
            >
              {rates.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}x
                </option>
              ))}
            </select>

            {fullscreenSupported && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                className="h-10 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm transition-colors cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        </div>

        <p className="mt-3 text-center text-[11px] text-zinc-600">
          Press <kbd className="px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400">L</kbd> or{' '}
          <kbd className="px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400">Esc</kbd> to return to video · Mobile browsers may pause audio when the screen locks.
        </p>
      </div>
    </div>
  );
}
