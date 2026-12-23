import { useCallback, useEffect, useRef, useState } from 'react';
import { Home, LogOut } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';

const DIALOG_CONFIG = {
  playlist: {
    titleId: 'exit-playlist-dialog-title',
    descriptionId: 'exit-playlist-dialog-description',
    title: 'Exit Playlist?',
    message:
      'Are you sure you want to leave this playlist? Your current playback position will be saved so you can continue later.',
    cancelLabel: 'Keep Watching',
    confirmLabel: 'Exit Playlist',
    confirmButtonClass: 'liquid-glass-rose text-rose-50',
    iconWrapperClass:
      'bg-rose-400/15 border-rose-200/35 text-rose-200 shadow-inner shadow-white/15',
    Icon: LogOut,
  },
  home: {
    titleId: 'go-home-dialog-title',
    descriptionId: 'go-home-dialog-description',
    title: 'Go back to Home?',
    message:
      'Your video is still playing. Do you want to leave the player and return to Home? Your progress will be saved.',
    cancelLabel: 'Stay Here',
    confirmLabel: 'Go to Home',
    confirmButtonClass: 'liquid-glass-blue text-white',
    iconWrapperClass:
      'bg-blue-400/18 border-blue-200/35 text-blue-200 shadow-inner shadow-white/15',
    Icon: Home,
  },
};

const EXIT_ANIMATION_MS = 140;

/**
 * Apple iOS Liquid Glass confirmation dialog preventing accidental taps/clicks
 * on Exit Playlist and Home across Cinema Mode, Playlist Mode, and Listener Mode.
 */
export function ExitConfirmationModal({ action, onConfirm, onCancel }) {
  const [isClosing, setIsClosing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const confirmLockRef = useRef(false);
  const closeTimerRef = useRef(null);
  const cancelButtonRef = useRef(null);
  const confirmButtonRef = useRef(null);
  const previousFocusRef = useRef(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  // Reset locks and move focus to the safe Cancel action whenever dialog opens
  useEffect(() => {
    if (!action) {
      clearCloseTimer();
      setIsClosing(false);
      setIsSubmitting(false);
      confirmLockRef.current = false;
      return undefined;
    }

    clearCloseTimer();
    setIsClosing(false);
    setIsSubmitting(false);
    confirmLockRef.current = false;

    previousFocusRef.current =
      typeof document !== 'undefined' ? document.activeElement : null;

    const focusTimer = setTimeout(() => {
      cancelButtonRef.current?.focus();
    }, 0);

    return () => {
      clearTimeout(focusTimer);
      clearCloseTimer();
      if (previousFocusRef.current?.isConnected) {
        previousFocusRef.current.focus();
      }
    };
  }, [action, clearCloseTimer]);

  const triggerCancel = useCallback(() => {
    if (!action || isClosing || confirmLockRef.current) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      onCancel();
      return;
    }

    setIsClosing(true);
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      onCancel();
    }, EXIT_ANIMATION_MS);
  }, [action, isClosing, onCancel, clearCloseTimer]);

  const triggerConfirm = useCallback(() => {
    if (!action || isClosing || confirmLockRef.current) return;
    confirmLockRef.current = true;
    setIsSubmitting(true);
    clearCloseTimer();
    onConfirm();
  }, [action, isClosing, onConfirm, clearCloseTimer]);

  // Capture Escape, Tab focus-trap, and swallow underlying player shortcuts while open
  useEffect(() => {
    if (!action) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        triggerCancel();
        return;
      }

      if (event.key === 'Tab') {
        const cancelEl = cancelButtonRef.current;
        const confirmEl = confirmButtonRef.current;
        if (!cancelEl || !confirmEl) return;

        if (event.shiftKey) {
          if (document.activeElement === cancelEl || document.activeElement === document.body) {
            event.preventDefault();
            confirmEl.focus();
          }
        } else if (document.activeElement === confirmEl || document.activeElement === document.body) {
          event.preventDefault();
          cancelEl.focus();
        }
        return;
      }

      if (event.key === 'l' || event.key === 'L' || event.code === 'Space' || event.key === ' ') {
        event.stopPropagation();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [action, triggerCancel]);

  if (!action || !DIALOG_CONFIG[action]) {
    return null;
  }

  const config = DIALOG_CONFIG[action];
  const Icon = config.Icon;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/55 backdrop-blur-[3px] touch-manipulation ${
        isClosing ? 'liquid-backdrop-exit' : 'liquid-backdrop-enter'
      }`}
      onClick={(e) => {
        e.stopPropagation();
        triggerCancel();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={config.titleId}
        aria-describedby={config.descriptionId}
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        className={`liquid-glass-modal liquid-glass-modal-overlay w-full max-w-[420px] rounded-[28px] p-6 sm:p-7 ${
          isClosing ? 'liquid-dialog-exit' : 'liquid-dialog-enter'
        }`}
      >
        <div
          className={`w-11 h-11 rounded-full border flex items-center justify-center mb-4 ${config.iconWrapperClass}`}
        >
          <Icon className="w-5 h-5" />
        </div>

        <h2
          id={config.titleId}
          className="text-lg sm:text-xl font-semibold text-white tracking-tight mb-2"
        >
          {config.title}
        </h2>

        <p
          id={config.descriptionId}
          className="text-sm text-zinc-200/85 mb-6 leading-relaxed"
        >
          {config.message}
        </p>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={isClosing || isSubmitting}
            onClick={triggerCancel}
            onPointerMove={handleLiquidPointerMove}
            onPointerLeave={handleLiquidPointerLeave}
            className="liquid-glass-btn min-h-[48px] h-12 px-5 rounded-full text-zinc-100 text-sm font-medium inline-flex items-center justify-center touch-manipulation cursor-pointer disabled:opacity-60"
          >
            {config.cancelLabel}
          </button>

          <button
            ref={confirmButtonRef}
            type="button"
            disabled={isClosing || isSubmitting}
            onClick={triggerConfirm}
            onPointerMove={handleLiquidPointerMove}
            onPointerLeave={handleLiquidPointerLeave}
            className={`${config.confirmButtonClass} min-h-[48px] h-12 px-5 rounded-full text-sm font-medium inline-flex items-center justify-center touch-manipulation cursor-pointer disabled:opacity-60`}
          >
            {config.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
