import { useState } from 'react';
import { ChevronDown, ChevronUp, Film, ListVideo, Play } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { formatPlaybackTime } from '../utils/youtube';

function PlaylistThumbnail({ videoId, title, isActive }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="relative w-20 h-11.5 rounded-lg overflow-hidden bg-white/[0.05] border border-white/[0.1] shrink-0 flex items-center justify-center">
      {!failed ? (
        <img
          src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`}
          alt={title || `Video ${videoId}`}
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <Film className="w-4 h-4 text-zinc-400" aria-hidden="true" />
      )}
      {isActive && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-blue-500/20 flex items-center justify-center"
        >
          <Play className="w-3.5 h-3.5 text-white fill-current drop-shadow" />
        </span>
      )}
    </div>
  );
}

/**
 * Dedicated scrollable playlist panel synchronized with the official YouTube IFrame Player API.
 * Displays video order, thumbnail, title (when available, else clean fallback),
 * currently playing highlight, and duration (only when reliably available).
 */
export function PlaylistPanel({
  playlistId,
  videoIds = [],
  currentIndex = 0,
  metadataByVideoId = {},
  onSelectVideoAt,
  defaultCollapsed = false,
}) {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);

  return (
    <aside
      aria-label="Playlist Videos"
      onPointerMove={handleLiquidPointerMove}
      onPointerLeave={handleLiquidPointerLeave}
      className="liquid-glass-panel w-full rounded-[24px] overflow-hidden"
    >
      {/* Collapsible Header */}
      <button
        type="button"
        onClick={() => setIsCollapsed((prev) => !prev)}
        aria-expanded={!isCollapsed}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.04] transition-colors cursor-pointer text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ListVideo className="w-4 h-4 text-blue-300 shrink-0" />
          <span className="text-sm font-semibold text-white/95 truncate">
            Playlist
          </span>
          {videoIds.length > 0 && (
            <span
              aria-label="Playlist position"
              className="text-xs px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/[0.16] text-zinc-100 tabular-nums shrink-0"
            >
              {Math.min(currentIndex + 1, videoIds.length)}/{videoIds.length}
            </span>
          )}
        </div>

        <span className="text-zinc-300 shrink-0">
          {isCollapsed ? (
            <ChevronDown className="w-4 h-4" />
          ) : (
            <ChevronUp className="w-4 h-4" />
          )}
        </span>
      </button>

      {!isCollapsed && (
        <div className="px-3 pb-3.5 pt-2 border-t border-white/[0.1]">
          <p className="px-1 mb-2 text-[11px] uppercase tracking-[0.16em] text-zinc-400 font-medium truncate">
            Playlist ID: {playlistId}
          </p>

          {videoIds.length === 0 ? (
            <p className="px-1 py-3 text-xs text-zinc-400">
              Loading playlist videos from YouTube…
            </p>
          ) : (
            <ol className="max-h-[380px] lg:max-h-[460px] overflow-y-auto pr-1 space-y-2">
              {videoIds.map((id, index) => {
                const isActive = index === currentIndex;
                const meta = metadataByVideoId[id] || {};
                const displayTitle = meta.title || `Playlist Video ${index + 1}`;
                const hasDuration =
                  typeof meta.duration === 'number' &&
                  Number.isFinite(meta.duration) &&
                  meta.duration > 0;

                return (
                  <li key={`${id}-${index}`}>
                    <button
                      type="button"
                      onClick={() => onSelectVideoAt(index)}
                      aria-current={isActive ? 'true' : undefined}
                      className={`w-full text-left rounded-2xl p-2 flex items-center gap-2.5 border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-500/18 border-blue-300/45 shadow-sm'
                          : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/[0.08] hover:border-white/[0.18]'
                      }`}
                    >
                      <span
                        className={`w-5 text-center text-[11px] font-medium tabular-nums shrink-0 ${
                          isActive ? 'text-blue-200' : 'text-zinc-400'
                        }`}
                      >
                        {index + 1}
                      </span>

                      <PlaylistThumbnail videoId={id} title={displayTitle} isActive={isActive} />

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-medium truncate ${
                            isActive ? 'text-white' : 'text-zinc-100'
                          }`}
                        >
                          {displayTitle}
                        </p>

                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-400">
                          {isActive ? (
                            <span className="text-blue-200 font-medium">Now Playing</span>
                          ) : (
                            <span className="truncate">youtu.be/{id}</span>
                          )}
                          {hasDuration && (
                            <span className="ml-auto tabular-nums text-zinc-300 shrink-0">
                              {formatPlaybackTime(meta.duration)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </aside>
  );
}
