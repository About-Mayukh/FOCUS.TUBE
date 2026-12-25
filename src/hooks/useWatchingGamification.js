import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_GAMIFICATION_CONFIG,
  sendDesktopHeartbeat,
  submitWatchingXpChunk,
} from '../services/desktopBackend';
import { getDesktopBridge, isElectron } from '../utils/platform';
import { loadXpOutbox, saveXpOutbox } from '../utils/storage';

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ft_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Tracks verified desktop watching time strictly when:
 * - Running inside Electron desktop (`isElectron()`)
 * - Video player state is genuinely PLAYING (`isPlaying === true`)
 * - App/document is visible (`visibilityState === 'visible'`)
 * - User is not paused due to inactivity and not offline
 *
 * Paused, buffering, hidden, and idle seconds earn 0 XP.
 * Completed chunks persist in a local outbox with idempotency keys so refreshes,
 * restarts, and offline reconnects never award duplicate XP.
 */
export function useWatchingGamification({
  isPlaying,
  isPausedByInactivity,
  isOffline,
  activeVideoId,
  telemetryState,
  authSession,
  gamificationConfig = DEFAULT_GAMIFICATION_CONFIG,
  onProgressUpdated,
}) {
  const desktop = isElectron();
  const bridge = getDesktopBridge();

  const chunkTargetSeconds = Math.max(30, gamificationConfig?.chunk_seconds || 120);
  const [currentChunkSeconds, setCurrentChunkSeconds] = useState(0);
  const [pendingOutboxCount, setPendingOutboxCount] = useState(() =>
    desktop ? loadXpOutbox().length : 0
  );
  const [isVisible, setIsVisible] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  );
  const [appMeta, setAppMeta] = useState(() => ({
    platform: bridge?.platform || 'darwin',
    arch: bridge?.arch || null,
    version: '1.0.0',
  }));

  const sessionTokenRef = useRef(makeId());
  const telemetryUnsentSecondsRef = useRef(0);
  const flushingRef = useRef(false);
  const onProgressUpdatedRef = useRef(onProgressUpdated);
  onProgressUpdatedRef.current = onProgressUpdated;

  const userId = authSession?.user?.id || null;

  useEffect(() => {
    if (!bridge?.getAppInfo) return undefined;
    let active = true;
    bridge
      .getAppInfo()
      .then((info) => {
        if (active && info) {
          setAppMeta({
            platform: info.platform || bridge.platform || 'darwin',
            arch: info.arch || bridge.arch || null,
            version: info.version || '1.0.0',
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [bridge]);

  useEffect(() => {
    if (!desktop || typeof document === 'undefined') return undefined;
    const handleVisibility = () => {
      setIsVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [desktop]);

  const flushXpOutbox = useCallback(async () => {
    if (!desktop || !userId || isOffline || flushingRef.current) return;
    const queued = loadXpOutbox();
    setPendingOutboxCount(queued.length);
    if (queued.length === 0) return;

    flushingRef.current = true;
    const remaining = [];
    let latestAwardResult = null;

    try {
      for (let i = 0; i < queued.length; i += 1) {
        const item = queued[i];
        try {
          const result = await submitWatchingXpChunk({
            installId: telemetryState.installId,
            platform: item.platform || appMeta.platform,
            version: item.version || appMeta.version,
            sessionToken: item.sessionToken || sessionTokenRef.current,
            videoId: item.videoId || null,
            eligibleSeconds: item.eligibleSeconds,
            idempotencyKey: item.idempotencyKey,
          });
          latestAwardResult = result;
        } catch (err) {
          const msg = String(err?.message || '').toLowerCase();
          // Drop permanently invalid chunks rather than blocking the queue forever; keep transient/network errors
          const isPermanentValidation =
            err?.code === '22023' || msg.includes('invalid') || msg.includes('bounds');
          if (!isPermanentValidation) {
            remaining.push(...queued.slice(i));
            break;
          }
        }
      }
    } finally {
      saveXpOutbox(remaining);
      setPendingOutboxCount(remaining.length);
      flushingRef.current = false;
      if (latestAwardResult) {
        onProgressUpdatedRef.current?.(latestAwardResult);
      }
    }
  }, [desktop, userId, isOffline, telemetryState.installId, appMeta]);

  // Flush queued XP chunks when user signs in or network comes back online
  useEffect(() => {
    if (desktop && userId && !isOffline) {
      flushXpOutbox();
    }
  }, [desktop, userId, isOffline, flushXpOutbox]);

  const flushTelemetryHeartbeat = useCallback(async () => {
    if (!desktop || telemetryState.consentStatus !== 'accepted' || isOffline) return;
    const delta = telemetryUnsentSecondsRef.current;
    if (delta <= 0) return;
    telemetryUnsentSecondsRef.current = 0;

    try {
      await sendDesktopHeartbeat({
        installId: telemetryState.installId,
        platform: appMeta.platform,
        arch: appMeta.arch,
        version: appMeta.version,
        sessionToken: sessionTokenRef.current,
        addedEligibleSeconds: delta,
        consentStatus: telemetryState.consentStatus,
      });
    } catch {
      // Restore unsent seconds safely on transient failure
      telemetryUnsentSecondsRef.current += delta;
    }
  }, [desktop, telemetryState.consentStatus, telemetryState.installId, isOffline, appMeta]);

  // Tick every 1 second ONLY when video is genuinely playing, window visible, active, and in desktop mode
  const isEligibleTick =
    desktop && Boolean(isPlaying) && isVisible && !isPausedByInactivity && !isOffline;

  useEffect(() => {
    if (!isEligibleTick) return undefined;

    const timer = setInterval(() => {
      if (telemetryState.consentStatus === 'accepted') {
        telemetryUnsentSecondsRef.current += 1;
        if (telemetryUnsentSecondsRef.current >= 30) {
          flushTelemetryHeartbeat();
        }
      }

      if (!userId) {
        return;
      }

      setCurrentChunkSeconds((prev) => {
        const next = prev + 1;
        if (next >= chunkTargetSeconds) {
          const outbox = loadXpOutbox();
          outbox.push({
            idempotencyKey: makeId(),
            videoId: activeVideoId || null,
            eligibleSeconds: chunkTargetSeconds,
            sessionToken: sessionTokenRef.current,
            platform: appMeta.platform,
            version: appMeta.version,
            createdAt: Date.now(),
          });
          saveXpOutbox(outbox);
          setPendingOutboxCount(outbox.length);
          queueMicrotask(() => flushXpOutbox());
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [
    isEligibleTick,
    telemetryState.consentStatus,
    userId,
    chunkTargetSeconds,
    activeVideoId,
    appMeta,
    flushTelemetryHeartbeat,
    flushXpOutbox,
  ]);

  return {
    currentChunkSeconds,
    chunkTargetSeconds,
    pendingOutboxCount,
    flushXpOutbox,
  };
}
