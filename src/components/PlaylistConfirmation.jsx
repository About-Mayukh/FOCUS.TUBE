import { useEffect } from 'react';
import { ListVideo } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';

/**
 * Apple-inspired Liquid Glass confirmation modal for detected YouTube playlist URLs.
 */
export function PlaylistConfirmation({ pendingPlaylist, onConfirm, onCancel }) {
  useEffect(() => {
    if (!pendingPlaylist) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingPlaylist, onCancel]);

  if (!pendingPlaylist) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[3px]"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="playlist-modal-heading"
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-modal w-full max-w-md rounded-[26px] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-11 h-11 rounded-full bg-blue-400/18 border border-blue-200/35 text-blue-200 flex items-center justify-center mb-4 shadow-inner shadow-white/15">
          <ListVideo className="w-5 h-5" />
        </div>

        <h2
          id="playlist-modal-heading"
          className="text-lg font-semibold text-white mb-2"
        >
          Playlist detected!
        </h2>

        <p className="text-sm text-zinc-200/80 mb-6 leading-relaxed">
          Do you want to play the entire playlist?
        </p>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="liquid-glass-btn h-11 px-5 rounded-full text-zinc-100 text-sm font-medium cursor-pointer"
          >
            No, Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="liquid-glass-blue h-11 px-5 rounded-full text-white text-sm font-medium cursor-pointer"
          >
            Yes, Play Playlist
          </button>
        </div>
      </div>
    </div>
  );
}
