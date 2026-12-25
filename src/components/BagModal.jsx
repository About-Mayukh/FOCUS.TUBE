import { useEffect, useMemo, useState } from 'react';
import { Bookmark, Play, Plus, Search, Trash2, X } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { parseYouTubeUrl } from '../utils/youtube';

/**
 * Local-only "Bag" modal for saving YouTube video links to watch later.
 * STRICT PRIVACY: Saved links remain exclusively on the local device (`focustube_bag_v1`),
 * never uploaded to Supabase or synchronized across devices, and kept strictly separate
 * from Next Play queue and Playlist Mode.
 */
export function BagModal({ isOpen, bagVideos = [], onAddToBag, onRemoveFromBag, onWatchFromBag, onClose }) {
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bagVideos;
    return bagVideos.filter(
      (item) =>
        (item.title || '').toLowerCase().includes(q) ||
        item.videoId.toLowerCase().includes(q) ||
        item.canonicalUrl.toLowerCase().includes(q)
    );
  }, [bagVideos, searchQuery]);

  if (!isOpen) return null;

  const handleSubmit = (event) => {
    event.preventDefault();
    const parsed = parseYouTubeUrl(urlInput);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    if (parsed.kind === 'playlist') {
      setError('Bag saves individual YouTube videos only. Paste a video URL instead.');
      return;
    }

    const res = onAddToBag({
      videoId: parsed.videoId,
      canonicalUrl: parsed.canonicalUrl,
      title: titleInput.trim() || `Video ${parsed.videoId}`,
    });

    if (!res?.ok) {
      setError(res?.error || 'Unable to save video to Bag.');
      return;
    }

    setError('');
    setUrlInput('');
    setTitleInput('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bag-modal-heading"
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-modal w-full max-w-xl max-h-[86vh] flex flex-col rounded-[26px] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-blue-400/15 border border-blue-200/30 text-blue-200 inline-flex items-center justify-center">
              <Bookmark className="w-4 h-4" />
            </span>
            <div>
              <h2 id="bag-modal-heading" className="text-base sm:text-lg font-semibold text-white">
                Bag ({bagVideos.length})
              </h2>
              <p className="text-xs text-zinc-300/75">
                Stored locally on this device only · Separate from Next Play queue
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Bag"
            className="liquid-glass-circle w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-200 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Save new link form */}
        <form onSubmit={handleSubmit} className="space-y-2.5 mb-4 shrink-0">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (error) setError('');
              }}
              placeholder="Paste YouTube video link to save..."
              aria-label="YouTube link for Bag"
              className="liquid-glass-inset flex-1 h-10 px-3.5 rounded-xl text-sm text-white placeholder:text-zinc-400/65 focus:outline-none"
            />
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Optional note/title"
              aria-label="Optional title for Bag item"
              className="liquid-glass-inset sm:w-44 h-10 px-3.5 rounded-xl text-sm text-white placeholder:text-zinc-400/65 focus:outline-none"
            />
            <button
              type="submit"
              className="liquid-glass-blue h-10 px-4 rounded-full text-xs sm:text-sm font-medium text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Save</span>
            </button>
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-200">
              {error}
            </p>
          )}
        </form>

        {/* Search saved videos */}
        {bagVideos.length > 0 && (
          <div className="relative mb-3 shrink-0">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved videos..."
              aria-label="Search Bag videos"
              className="liquid-glass-inset w-full h-9 pl-9 pr-3 rounded-xl text-xs sm:text-sm text-white placeholder:text-zinc-400/65 focus:outline-none"
            />
          </div>
        )}

        {/* Saved list */}
        <div className="overflow-y-auto space-y-2 pr-1 flex-1">
          {filteredVideos.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] py-8 px-4 text-center text-xs text-zinc-400">
              {bagVideos.length === 0
                ? 'Your Bag is empty. Save links here to watch anytime on this device.'
                : 'No saved videos match your search.'}
            </div>
          ) : (
            filteredVideos.map((item) => (
              <div
                key={item.videoId}
                className="rounded-2xl border border-white/12 bg-white/[0.03] p-2.5 flex items-center gap-3"
              >
                <img
                  src={item.thumbnailUrl}
                  alt={item.title || `Thumbnail for ${item.videoId}`}
                  loading="lazy"
                  className="w-20 h-12 rounded-lg object-cover bg-zinc-900 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-medium text-white truncate">
                    {item.title || `Video ${item.videoId}`}
                  </p>
                  <p className="text-[11px] text-zinc-400 truncate">{item.canonicalUrl}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onWatchFromBag(item.videoId, item.canonicalUrl);
                      onClose();
                    }}
                    aria-label={`Watch ${item.videoId} from Bag`}
                    className="liquid-glass-blue h-8 px-3 rounded-full text-xs font-medium text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Watch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFromBag(item.videoId)}
                    aria-label={`Remove ${item.videoId} from Bag`}
                    className="liquid-glass-btn w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-300 hover:text-rose-200 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
