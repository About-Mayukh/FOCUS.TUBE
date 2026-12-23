/**
 * Authorized Advertisement Provider Contract & Session Controller.
 *
 * IMPORTANT:
 * This module is ONLY for first-party or authorized media playback systems
 * that explicitly expose ad lifecycle events and skip permissions.
 * It must NEVER be used to fake, hide, mute, or bypass YouTube advertisements.
 */

/**
 * Creates an authorized advertisement playback session.
 * Emits synchronized events driven strictly by the provider's clock/state:
 * - adStart: { type: 'adStart', duration, skippable, skipAfterSeconds }
 * - adTimeUpdate: { type: 'adTimeUpdate', remainingSeconds, duration }
 * - adSkipEnabled: { type: 'adSkipEnabled' }
 * - adComplete: { type: 'adComplete', reason: 'completed' | 'skipped' }
 *
 * @param {object} options
 * @param {number} options.durationSeconds - Total authorized ad duration in seconds
 * @param {boolean} [options.skippable=false] - Whether the ad provider allows skipping
 * @param {number} [options.skipAfterSeconds=5] - Seconds elapsed before provider enables skip
 * @param {number} [options.tickMs=1000] - Provider update interval in milliseconds
 */
export function createAuthorizedAdProvider({
  durationSeconds = 10,
  skippable = false,
  skipAfterSeconds = 5,
  tickMs = 1000,
} = {}) {
  const listeners = new Set();
  let remaining = Math.max(0, Math.ceil(durationSeconds));
  const total = remaining;
  let elapsed = 0;
  let skipEnabled = false;
  let finished = false;
  let timerId = null;

  function emit(event) {
    listeners.forEach((listener) => listener(event));
  }

  function stopTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function complete(reason) {
    if (finished) return;
    finished = true;
    stopTimer();
    emit({ type: 'adComplete', reason });
  }

  function checkAndEnableSkip() {
    if (skippable && !skipEnabled && elapsed >= skipAfterSeconds && !finished) {
      skipEnabled = true;
      emit({ type: 'adSkipEnabled' });
    }
  }

  function start() {
    if (finished) return;

    emit({
      type: 'adStart',
      duration: total,
      skippable: Boolean(skippable),
      skipAfterSeconds: skippable ? skipAfterSeconds : null,
    });

    emit({
      type: 'adTimeUpdate',
      remainingSeconds: remaining,
      duration: total,
    });

    if (total === 0) {
      complete('completed');
      return;
    }

    checkAndEnableSkip();

    timerId = setInterval(() => {
      if (finished) return;

      elapsed += 1;
      remaining = Math.max(0, total - elapsed);

      emit({
        type: 'adTimeUpdate',
        remainingSeconds: remaining,
        duration: total,
      });

      checkAndEnableSkip();

      if (remaining <= 0) {
        complete('completed');
      }
    }, tickMs);
  }

  function skip() {
    // Only honor skip if the provider explicitly allowed and enabled skipping
    if (!skippable || !skipEnabled || finished) {
      return false;
    }
    complete('skipped');
    return true;
  }

  function destroy() {
    finished = true;
    stopTimer();
    listeners.clear();
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    start,
    skip,
    destroy,
    subscribe,
    getState: () => ({
      duration: total,
      remainingSeconds: remaining,
      skippable: Boolean(skippable),
      skipEnabled,
      finished,
    }),
  };
}
