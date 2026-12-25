import { useEffect } from 'react';
import { Download, Trash2, X } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { MAX_QUEUE_SIZE } from '../utils/youtube';
import { isElectron } from '../utils/platform';

/**
 * Apple-inspired Liquid Glass Settings modal for FocusTube preferences,
 * queue clearing, and authorized advertisement preview.
 */
export function SettingsPanel({
  isOpen,
  settings,
  hasSavedVideo,
  queueCount = 0,
  isInPlayer,
  onClose,
  onUpdateSettings,
  onClearSavedVideo,
  onClearQueue,
  onPreviewAuthorizedAd,
  onOpenUpdateCentre,
  telemetryConsent,
  onToggleTelemetryConsent,
}) {
  const isDesktopApp = isElectron();
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-modal w-full max-w-md rounded-[26px] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 id="settings-title" className="text-base sm:text-lg font-semibold text-white">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="liquid-glass-circle w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-200 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Default Cinema Mode */}
          <div className="flex items-center justify-between gap-4 py-1">
            <div>
              <p className="text-sm font-medium text-white/95">Default cinema mode</p>
              <p className="text-xs text-zinc-300/75">
                Use a pure black backdrop when watching videos.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.defaultCinemaMode}
              aria-label="Default cinema mode"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  defaultCinemaMode: !settings.defaultCinemaMode,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors cursor-pointer ${
                settings.defaultCinemaMode
                  ? 'bg-blue-400/70 border-blue-200/50'
                  : 'bg-white/12 border-white/20'
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform mt-0.5 ${
                  settings.defaultCinemaMode ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Remember last video */}
          <div className="flex items-center justify-between gap-4 py-1 border-t border-white/[0.1] pt-4">
            <div>
              <p className="text-sm font-medium text-white/95">Remember last video</p>
              <p className="text-xs text-zinc-300/75">
                Keep your last pasted URL in this browser only.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.rememberLastVideo}
              aria-label="Remember last video"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  rememberLastVideo: !settings.rememberLastVideo,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors cursor-pointer ${
                settings.rememberLastVideo
                  ? 'bg-blue-400/70 border-blue-200/50'
                  : 'bg-white/12 border-white/20'
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform mt-0.5 ${
                  settings.rememberLastVideo ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Clear saved video */}
          <div className="flex items-center justify-between gap-4 border-t border-white/[0.1] pt-4">
            <div>
              <p className="text-sm font-medium text-white/95">Saved video link</p>
              <p className="text-xs text-zinc-300/75">
                {hasSavedVideo ? 'One link saved locally.' : 'No video link saved.'}
              </p>
            </div>
            <button
              type="button"
              disabled={!hasSavedVideo}
              onClick={onClearSavedVideo}
              className={`h-9 px-3.5 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 transition-all ${
                hasSavedVideo
                  ? 'liquid-glass-btn text-white cursor-pointer'
                  : 'bg-white/[0.03] border-white/[0.08] text-zinc-500 cursor-not-allowed'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>

          {/* Clear Next Play Queue */}
          <div className="flex items-center justify-between gap-4 border-t border-white/[0.1] pt-4">
            <div>
              <p className="text-sm font-medium text-white/95">Next Play queue</p>
              <p className="text-xs text-zinc-300/75">
                {queueCount > 0
                  ? `${queueCount}/${MAX_QUEUE_SIZE} videos saved locally.`
                  : 'Queue is empty.'}
              </p>
            </div>
            <button
              type="button"
              disabled={queueCount === 0}
              onClick={onClearQueue}
              className={`h-9 px-3.5 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 transition-all ${
                queueCount > 0
                  ? 'liquid-glass-btn text-white cursor-pointer'
                  : 'bg-white/[0.03] border-white/[0.08] text-zinc-500 cursor-not-allowed'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Queue</span>
            </button>
          </div>

          {/* Local-Only Appearance Theme */}
          <div className="border-t border-white/[0.1] pt-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div>
                <p className="text-sm font-medium text-white/95">Appearance theme</p>
                <p className="text-xs text-zinc-300/75">
                  Saved locally on this device only.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Appearance theme">
              {[
                { id: 'midnight', label: 'Midnight' },
                { id: 'obsidian', label: 'Obsidian' },
                { id: 'aurora', label: 'Aurora' },
              ].map((option) => {
                const selected = (settings.theme || 'midnight') === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        theme: option.id,
                      })
                    }
                    className={`h-9 rounded-full text-xs font-medium transition-all cursor-pointer ${
                      selected
                        ? 'liquid-glass-blue text-white'
                        : 'liquid-glass-btn text-zinc-300 hover:text-white'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inactivity Security Info */}
          <div className="border-t border-white/[0.1] pt-4">
            <p className="text-xs font-medium text-white/90">Inactivity Protection</p>
            <p className="text-[11px] text-zinc-300/75 mt-0.5">
              Playback automatically pauses after 45 minutes of no interaction.
            </p>
          </div>

          {/* Desktop-Only Analytics Consent & Manual Update Centre */}
          {isDesktopApp && typeof onToggleTelemetryConsent === 'function' && (
            <div className="flex items-center justify-between gap-4 border-t border-white/[0.1] pt-4">
              <div>
                <p className="text-sm font-medium text-white/95">Desktop analytics</p>
                <p className="text-xs text-zinc-300/75">
                  Share anonymous app version &amp; watch activity (never URLs or Bag).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={telemetryConsent === 'accepted'}
                aria-label="Toggle desktop analytics"
                onClick={onToggleTelemetryConsent}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-all cursor-pointer ${
                  telemetryConsent === 'accepted'
                    ? 'bg-blue-500/75 border-blue-200/45 shadow-[0_0_16px_rgba(96,165,250,0.28)]'
                    : 'bg-white/[0.08] border-white/[0.16]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                    telemetryConsent === 'accepted' ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          )}

          {isDesktopApp && onOpenUpdateCentre && (
            <div className="flex items-center justify-between gap-4 border-t border-white/[0.1] pt-4">
              <div>
                <p className="text-sm font-medium text-white/95">Software updates</p>
                <p className="text-xs text-zinc-300/75">
                  Check manually for desktop releases.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUpdateCentre();
                }}
                className="liquid-glass-btn h-9 px-3.5 rounded-full text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-200" />
                <span>Update Centre</span>
              </button>
            </div>
          )}

          {/* Authorized Ad Mode Preview */}
          {isInPlayer && (
            <div className="border-t border-white/[0.1] pt-4">
              <p className="text-xs font-medium text-white/90 mb-1">
                Authorized Ad Experience Preview
              </p>
              <p className="text-[11px] text-zinc-300/75 mb-3 leading-relaxed">
                Preview FOCUS.TUBE&apos;s synchronized black-screen ad mode for authorized content. YouTube&apos;s own ads remain untouched.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onPreviewAuthorizedAd({ skippable: false, durationSeconds: 5 });
                    onClose();
                  }}
                  className="liquid-glass-btn h-8 px-3.5 rounded-full text-xs text-zinc-100 cursor-pointer"
                >
                  Non-skippable (5s)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPreviewAuthorizedAd({
                      skippable: true,
                      durationSeconds: 8,
                      skipAfterSeconds: 3,
                    });
                    onClose();
                  }}
                  className="liquid-glass-btn h-8 px-3.5 rounded-full text-xs text-zinc-100 cursor-pointer"
                >
                  Skippable (8s)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
