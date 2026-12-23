import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ListMusic,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { MAX_QUEUE_SIZE } from '../utils/youtube';

/**
 * Collapsible Liquid Glass Next Play Queue panel supporting up to 5 individual videos.
 */
export function NextPlayQueue({
  activeVideoId,
  activeVideoTitle,
  isLiveStream = false,
  playlistMode,
  queue,
  queueComplete,
  onAddToQueue,
  onRemoveFromQueue,
  onClearQueue,
  onPlayQueuedNow,
  defaultCollapsed = false,
}) {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const [queueUrl, setQueueUrl] = useState('');
  const [queueError, setQueueError] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const result = onAddToQueue(queueUrl);
    if (!result.ok) {
      setQueueError(result.error);
      return;
    }
    setQueueError('');
    setQueueUrl('');
  };

  return (
    <aside
      aria-label="Next Play Queue"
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
          <ListMusic className="w-4 h-4 text-blue-200 shrink-0" />
          <span className="text-sm font-semibold text-white/95 truncate">
            Next Play
          </span>
          <span
            aria-label="Queue count"
            className="text-xs px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/[0.16] text-zinc-100 tabular-nums shrink-0"
          >
            {queue.length}/{MAX_QUEUE_SIZE}
          </span>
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
        <div className="px-4 pb-4 pt-2 border-t border-white/[0.1] space-y-4">
          {/* Now Playing Section */}
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-300/75 font-medium mb-1.5">
              Now Playing
            </p>
            {playlistMode ? (
              <div className="rounded-2xl bg-blue-400/12 border border-blue-200/25 px-3 py-2.5">
                <p className="text-xs font-medium text-blue-100">Playlist Mode Active</p>
                <p className="text-xs text-zinc-200/80 truncate mt-0.5">
                  {activeVideoTitle || `Playlist: ${playlistMode.playlistId}`}
                </p>
              </div>
            ) : activeVideoId ? (
              <div className="rounded-2xl bg-white/[0.045] border border-white/[0.1] px-3 py-2.5 flex items-center gap-2.5">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isLiveStream ? 'bg-rose-400 animate-pulse' : 'bg-blue-300'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-medium text-white truncate">
                      {activeVideoTitle || `YouTube Video (${activeVideoId})`}
                    </p>
                    {isLiveStream && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-300/35 text-rose-100 shrink-0">
                        LIVE
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-300/70 truncate">
                    youtu.be/{activeVideoId}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white/[0.04] border border-white/[0.09] px-3 py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-300/80">Nothing playing right now</span>
                {queue.length > 0 && onPlayQueuedNow && (
                  <button
                    type="button"
                    onClick={onPlayQueuedNow}
                    className="liquid-glass-blue h-7 px-3 rounded-full text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Play Next</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Playlist Mode Notice */}
          {playlistMode && (
            <p className="text-[11px] text-zinc-300/75 leading-relaxed">
              Individual queue auto-advance is paused while Playlist Mode is active.
            </p>
          )}

          {/* Queue Complete Message */}
          {queueComplete && queue.length === 0 && !playlistMode && (
            <div
              role="status"
              className="rounded-2xl bg-emerald-400/12 border border-emerald-300/25 px-3 py-2.5 flex items-center gap-2 text-xs text-emerald-100"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
              <span>Your queue is complete!</span>
            </div>
          )}

          {/* Next Play List */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-300/75 font-medium">
                Next Play ({queue.length}/{MAX_QUEUE_SIZE})
              </p>

              {queue.length > 0 && (
                <button
                  type="button"
                  onClick={onClearQueue}
                  aria-label="Clear Queue"
                  className="text-xs text-zinc-300/80 hover:text-rose-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Queue</span>
                </button>
              )}
            </div>

            {queue.length === 0 ? (
              <p className="text-xs text-zinc-300/70 py-2">
                No videos queued yet. Add up to {MAX_QUEUE_SIZE} individual videos below.
              </p>
            ) : (
              <ol className="space-y-2">
                {queue.map((item, index) => (
                  <li
                    key={item.videoId}
                    className="rounded-2xl bg-white/[0.045] hover:bg-white/[0.08] border border-white/[0.1] hover:border-white/[0.18] px-3 py-2 flex items-center justify-between gap-2.5 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-white/[0.09] border border-white/[0.12] text-zinc-200 text-[11px] font-medium inline-flex items-center justify-center shrink-0 tabular-nums">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">
                          Video {item.videoId}
                        </p>
                        <p className="text-[11px] text-zinc-300/70 truncate">
                          youtu.be/{item.videoId}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveFromQueue(item.videoId)}
                      aria-label={`Remove video ${item.videoId} from queue`}
                      title="Remove from queue"
                      className="w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-300 hover:text-rose-200 hover:bg-white/[0.1] transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Add to Queue Form */}
          <form onSubmit={handleSubmit} noValidate className="space-y-2 pt-1">
            <label htmlFor="queue-url-input" className="sr-only">
              Add YouTube video URL to queue
            </label>
            <div className="flex gap-2">
              <input
                id="queue-url-input"
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck="false"
                value={queueUrl}
                onChange={(e) => {
                  setQueueUrl(e.target.value);
                  if (queueError) setQueueError('');
                }}
                placeholder="Paste YouTube link to queue..."
                className="liquid-glass-inset flex-1 min-w-0 h-10 px-3.5 rounded-xl text-xs sm:text-sm text-white placeholder:text-zinc-300/55 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add to Queue"
                className="liquid-glass-btn h-10 px-3.5 rounded-xl text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-blue-200" />
                <span>Add</span>
              </button>
            </div>

            {queueError && (
              <div
                role="alert"
                className="flex items-start gap-1.5 text-xs text-rose-100 bg-rose-500/15 border border-rose-300/25 rounded-xl px-2.5 py-2"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-200" />
                <span>{queueError}</span>
              </div>
            )}
          </form>
        </div>
      )}
    </aside>
  );
}
