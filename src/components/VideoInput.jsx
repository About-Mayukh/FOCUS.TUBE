import { Play, X, AlertCircle, ListPlus } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { NextPlayQueue } from './NextPlayQueue';

/**
 * Homepage Liquid Glass input experience.
 * Transparent optical glass lens lets cosmic stars and soft blue light shine through.
 */
export function VideoInput({
  urlInput,
  onUrlChange,
  onSubmit,
  onAddToQueueFromInput,
  onClear,
  error,
  hasSavedUrl,
  queue,
  queueComplete,
  onAddToQueue,
  onRemoveFromQueue,
  onClearQueue,
  onPlayQueuedNow,
}) {
  const handleFormSubmit = (event) => {
    event.preventDefault();
    onSubmit(urlInput);
  };

  return (
    <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 pb-10 pt-6">
      <div className="w-full max-w-2xl text-center">
        <div
          onPointerMove={handleLiquidPointerMove}
          onPointerLeave={handleLiquidPointerLeave}
          className="liquid-glass-hero rounded-[28px] px-5 py-7 sm:px-9 sm:py-10"
        >
          <div>
            <p className="text-[11px] sm:text-xs uppercase tracking-[0.24em] text-blue-200/85 font-medium mb-3.5">
              One link. One video. Zero distractions.
            </p>

            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-white mb-3">
              Your video. Your space.
            </h1>

            <p className="text-sm sm:text-base text-zinc-300/85 mb-7 sm:mb-9">
              Watch without the distractions.
            </p>

            <form onSubmit={handleFormSubmit} noValidate className="w-full">
              <div className="flex flex-col sm:flex-row gap-3 items-stretch">
                <div className="relative flex-1">
                  <label htmlFor="youtube-url-input" className="sr-only">
                    YouTube video URL
                  </label>
                  <input
                    id="youtube-url-input"
                    type="url"
                    inputMode="url"
                    autoComplete="off"
                    spellCheck="false"
                    value={urlInput}
                    onChange={(e) => onUrlChange(e.target.value)}
                    placeholder="Paste your YouTube video link here..."
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? 'url-error-message' : 'supported-links-help'}
                    className="liquid-glass-inset w-full h-13 sm:h-14 pl-4 pr-11 rounded-2xl text-sm sm:text-base text-white placeholder:text-zinc-300/55 focus:outline-none"
                  />

                  {urlInput && (
                    <button
                      type="button"
                      onClick={onClear}
                      aria-label="Clear video link"
                      title="Clear"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex gap-2.5 shrink-0">
                  <button
                    type="submit"
                    onPointerMove={handleLiquidPointerMove}
                    onPointerLeave={handleLiquidPointerLeave}
                    className="liquid-glass-blue flex-1 sm:flex-initial h-13 sm:h-14 px-6 rounded-2xl text-white font-medium text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current text-blue-100" />
                    <span>Play Video</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onAddToQueueFromInput(urlInput)}
                    onPointerMove={handleLiquidPointerMove}
                    onPointerLeave={handleLiquidPointerLeave}
                    aria-label="Add to Queue"
                    title="Add to Next Play Queue"
                    className="liquid-glass-btn h-13 sm:h-14 px-4 rounded-2xl text-zinc-100 hover:text-white font-medium text-sm inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
                  >
                    <ListPlus className="w-4 h-4 text-blue-200" />
                    <span>Queue</span>
                  </button>
                </div>
              </div>

              {error && (
                <div
                  id="url-error-message"
                  role="alert"
                  className="mt-4 inline-flex items-start gap-2 text-left text-xs sm:text-sm text-rose-100 border border-rose-300/25 bg-rose-500/15 rounded-2xl px-3.5 py-2.5 w-full"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-200" />
                  <span>{error}</span>
                </div>
              )}

              <p
                id="supported-links-help"
                className="mt-4 text-xs text-zinc-300/70 leading-relaxed"
              >
                Supports <span className="text-zinc-200">youtube.com/watch?v=…</span>,{' '}
                <span className="text-zinc-200">youtu.be/…</span>,{' '}
                <span className="text-zinc-200">youtube.com/shorts/…</span>,{' '}
                <span className="text-zinc-200">youtube.com/live/…</span>,{' '}
                <span className="text-zinc-200">youtube.com/embed/…</span>, and playlists
              </p>

              {hasSavedUrl && (
                <p className="mt-2 text-[11px] text-zinc-400/80">
                  Your last video link was restored locally.
                </p>
              )}
            </form>
          </div>
        </div>

        {(queue.length > 0 || queueComplete) && (
          <div className="mt-6 text-left">
            <NextPlayQueue
              activeVideoId={null}
              activeVideoTitle=""
              playlistMode={null}
              queue={queue}
              queueComplete={queueComplete}
              onAddToQueue={onAddToQueue}
              onRemoveFromQueue={onRemoveFromQueue}
              onClearQueue={onClearQueue}
              onPlayQueuedNow={onPlayQueuedNow}
            />
          </div>
        )}
      </div>
    </main>
  );
}
