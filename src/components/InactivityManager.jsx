import { useEffect, useRef } from 'react';
import { PauseCircle, Play } from 'lucide-react';
import { DEFAULT_INACTIVITY_MS } from '../utils/storage';

/**
 * Tracks user interactions (mouse, keyboard, touch, and player controls) across
 * both Cinema Mode and Listener Mode. Automatically pauses playback after 45 minutes
 * (or configured timeoutMs) of continuous inactivity and displays a Resume prompt.
 */
export function InactivityManager({
  isActive,
  isPausedByInactivity,
  timeoutMs = DEFAULT_INACTIVITY_MS,
  activitySignal = 0,
  onInactivityTimeout,
  onResume,
}) {
  const timerRef = useRef(null);
  const onTimeoutRef = useRef(onInactivityTimeout);
  onTimeoutRef.current = onInactivityTimeout;

  useEffect(() => {
    if (!isActive || isPausedByInactivity) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return undefined;
    }

    const scheduleTimeout = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        onTimeoutRef.current?.();
      }, timeoutMs);
    };

    const handleActivity = () => {
      scheduleTimeout();
    };

    scheduleTimeout();

    const events = ['mousemove', 'mousedown', 'click', 'keydown', 'touchstart', 'touchmove'];
    events.forEach((evt) => {
      window.addEventListener(evt, handleActivity, { passive: true });
    });

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      events.forEach((evt) => {
        window.removeEventListener(evt, handleActivity);
      });
    };
  }, [isActive, isPausedByInactivity, timeoutMs, activitySignal]);

  if (!isActive || !isPausedByInactivity) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inactivity-heading"
      className="fixed inset-0 z-40 bg-black/65 flex items-center justify-center p-4"
    >
      <div className="liquid-glass-modal w-full max-w-sm rounded-[26px] p-6 text-center">
        <div className="w-12 h-12 rounded-full bg-blue-400/18 border border-blue-200/35 text-blue-200 flex items-center justify-center mx-auto mb-4 shadow-inner shadow-white/15">
          <PauseCircle className="w-6 h-6" />
        </div>

        <h2
          id="inactivity-heading"
          className="text-lg font-semibold text-white mb-1.5"
        >
          Video paused due to inactivity.
        </h2>

        <p className="text-sm text-zinc-200/80 mb-6">
          Are you still watching?
        </p>

        <button
          type="button"
          onClick={onResume}
          className="liquid-glass-blue w-full h-11 px-5 rounded-full text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Resume Watching</span>
        </button>
      </div>
    </div>
  );
}
