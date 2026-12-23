import { useCallback, useEffect, useRef, useState } from 'react';
import { savePlaybackState } from '../utils/storage';
import { YOUTUBE_VIDEO_ID_REGEX, getYouTubeErrorMessage } from '../utils/youtube';

const YT_SCRIPT_SRC = 'https://www.youtube.com/iframe_api';

let apiLoadPromise = null;

/**
 * Loads the official YouTube IFrame Player API script exactly once.
 * Resolves with `window.YT` when `YT.Player` is ready to instantiate.
 */
export function loadYouTubeIFrameAPI() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API requires a browser environment.'));
  }

  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }

  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === 'function') {
        try {
          previousReady();
        } catch {
          // Ignore errors from unrelated listeners
        }
      }
      resolve(window.YT);
    };

    const existingScript = document.querySelector(`script[src="${YT_SCRIPT_SRC}"]`);
    if (existingScript) {
      if (window.YT && typeof window.YT.Player === 'function') {
        resolve(window.YT);
      }
      return;
    }

    const script = document.createElement('script');
    script.src = YT_SCRIPT_SRC;
    script.async = true;
    script.onerror = () => {
      apiLoadPromise = null;
      reject(
        new Error(
          'Could not load the YouTube player script. Check your internet connection or content blockers.'
        )
      );
    };

    const firstScript = document.getElementsByTagName('script')[0];
    if (firstScript && firstScript.parentNode) {
      firstScript.parentNode.insertBefore(script, firstScript);
    } else {
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}

/**
 * Standard YouTube PlayerState constants (mirroring window.YT.PlayerState).
 */
export const YT_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
};

/**
 * Reads supported metadata safely from an active YT.Player instance.
 * Preserves raw `-1` playlistIndex so uninitialized players are never mistaken for index 0.
 */
function readPlayerMetadata(instance) {
  try {
    const videoData = typeof instance.getVideoData === 'function' ? instance.getVideoData() : null;
    const playlist = typeof instance.getPlaylist === 'function' ? instance.getPlaylist() : null;
    const rawPlaylistIndex =
      typeof instance.getPlaylistIndex === 'function' ? instance.getPlaylistIndex() : -1;

    const playlistIds = Array.isArray(playlist)
      ? playlist.filter((id) => typeof id === 'string' && YOUTUBE_VIDEO_ID_REGEX.test(id))
      : [];

    const activeVideoId =
      typeof videoData?.video_id === 'string' && YOUTUBE_VIDEO_ID_REGEX.test(videoData.video_id)
        ? videoData.video_id
        : playlistIds.length > 0 && rawPlaylistIndex >= 0 && rawPlaylistIndex < playlistIds.length
          ? playlistIds[rawPlaylistIndex]
          : null;

    return {
      title: typeof videoData?.title === 'string' ? videoData.title : '',
      videoId: activeVideoId,
      isLive: videoData?.isLive === true,
      playlistIds,
      playlistLength: playlistIds.length,
      rawPlaylistIndex,
    };
  } catch {
    return {
      title: '',
      videoId: null,
      isLive: false,
      playlistIds: [],
      playlistLength: 0,
      rawPlaylistIndex: -1,
    };
  }
}

function areArraysEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * React hook wrapping the official YouTube IFrame Player API.
 * Supports on-demand videos, premieres, live streams, official playlists,
 * single-flight restoration locks, and canonical playback-state persistence.
 */
export function useYouTubePlayer({
  containerRef,
  videoId,
  playlistId = null,
  initialVideoId = null,
  initialPlaylistIndex = 0,
  initialStartSeconds = 0,
  autoPlay = true,
  isOffline = false,
  isListenerMode = false,
  restoreRequest = null,
  onVideoEnded,
}) {
  const playerRef = useRef(null);
  const sessionIdRef = useRef(0);
  const activeModeRef = useRef(null); // 'video' | 'playlist'
  const activeVideoIdRef = useRef(videoId || initialVideoId || null);
  const activePlaylistRef = useRef(null);
  const hasErrorRef = useRef(false);
  const isReadyRef = useRef(false);
  const isLiveRef = useRef(false);
  const isOfflineRef = useRef(isOffline);
  isOfflineRef.current = isOffline;

  const autoPlayRef = useRef(autoPlay);
  autoPlayRef.current = autoPlay;

  const initialPlaylistIndexRef = useRef(initialPlaylistIndex);
  initialPlaylistIndexRef.current = initialPlaylistIndex;

  const initialStartSecondsRef = useRef(initialStartSeconds);
  initialStartSecondsRef.current = initialStartSeconds;

  const onVideoEndedRef = useRef(onVideoEnded);
  onVideoEndedRef.current = onVideoEnded;

  const lastValidSnapshotRef = useRef(null);
  const restorationRef = useRef(null);
  const processedRestoreTokenRef = useRef(0);
  const restorationTimerRef = useRef(null);
  const pendingSeekVerifyRef = useRef(null);

  const [isLoading, setIsLoading] = useState(Boolean(videoId || playlistId));
  const [isReady, setIsReady] = useState(false);
  const [playerState, setPlayerState] = useState(YT_STATE.UNSTARTED);
  const [error, setError] = useState(null);
  const [restoreError, setRestoreError] = useState(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [availableRates, setAvailableRates] = useState([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
  const [videoTitle, setVideoTitle] = useState('');
  const [currentActiveVideoId, setCurrentActiveVideoId] = useState(
    videoId || initialVideoId || null
  );
  const [isLiveStream, setIsLiveStream] = useState(false);
  const [playlistVideoIds, setPlaylistVideoIds] = useState([]);
  const [playlistIndex, setPlaylistIndex] = useState(
    playlistId && Number.isInteger(initialPlaylistIndex) && initialPlaylistIndex >= 0
      ? initialPlaylistIndex
      : 0
  );
  const [playlistItemMetadata, setPlaylistItemMetadata] = useState({});
  const [reloadNonce, setReloadNonce] = useState(0);

  const clearRestorationLock = useCallback(() => {
    restorationRef.current = null;
    if (restorationTimerRef.current) {
      clearTimeout(restorationTimerRef.current);
      restorationTimerRef.current = null;
    }
    setIsRestoring(false);
  }, []);

  /**
   * Captures and persists the real player snapshot ONLY when the player is ready,
   * online, not mid-restoration, and has valid initialized metadata.
   */
  const captureAndSaveSnapshot = useCallback(
    ({ allowWhileOffline = false, forceState = null } = {}) => {
      if (isOfflineRef.current && !allowWhileOffline) return null;
      if (restorationRef.current) return null;
      if (hasErrorRef.current || !isReadyRef.current || !playerRef.current) {
        return null;
      }

      const instance = playerRef.current;
      try {
        const state =
          typeof forceState === 'number'
            ? forceState
            : typeof instance.getPlayerState === 'function'
              ? instance.getPlayerState()
              : YT_STATE.UNSTARTED;

        if (state === YT_STATE.UNSTARTED) return null;

        const meta = readPlayerMetadata(instance);
        const mode = activeModeRef.current === 'playlist' ? 'playlist' : 'video';

        if (mode === 'playlist') {
          if (meta.rawPlaylistIndex < 0 || meta.playlistLength === 0) {
            return null;
          }
        }

        const resolvedVideoId =
          meta.videoId ||
          (mode === 'video' ? activeVideoIdRef.current : null);

        if (mode === 'video' && !resolvedVideoId) return null;
        if (mode === 'playlist' && !activePlaylistRef.current) return null;

        const pos = instance.getCurrentTime?.();
        const safeTime = typeof pos === 'number' && Number.isFinite(pos) && pos >= 0 ? pos : 0;
        const rate = instance.getPlaybackRate?.();
        const safeRate =
          typeof rate === 'number' && Number.isFinite(rate) && rate >= 0.25 ? rate : 1;
        const vol = instance.getVolume?.();
        const safeVol =
          typeof vol === 'number' && Number.isFinite(vol)
            ? Math.max(0, Math.min(100, Math.round(vol)))
            : 100;
        const muted = typeof instance.isMuted === 'function' ? Boolean(instance.isMuted()) : false;

        const snapshot = {
          mode,
          playlistId: mode === 'playlist' ? activePlaylistRef.current : null,
          currentVideoId: resolvedVideoId,
          currentPlaylistIndex: mode === 'playlist' ? meta.rawPlaylistIndex : 0,
          currentTime: safeTime,
          wasPlaying: state === YT_STATE.PLAYING || state === YT_STATE.BUFFERING,
          playbackRate: safeRate,
          volume: safeVol,
          isMuted: muted,
          updatedAt: Date.now(),
        };

        lastValidSnapshotRef.current = snapshot;
        savePlaybackState(snapshot);
        return snapshot;
      } catch {
        return null;
      }
    },
    []
  );

  const syncPlaylistAndMeta = useCallback((instance) => {
    const meta = readPlayerMetadata(instance);
    const dur = instance.getDuration?.() || 0;

    if (meta.title) setVideoTitle(meta.title);
    if (meta.videoId) {
      activeVideoIdRef.current = meta.videoId;
      setCurrentActiveVideoId(meta.videoId);
    }
    if (meta.isLive && !isLiveRef.current) {
      isLiveRef.current = true;
      setIsLiveStream(true);
    }

    if (meta.playlistIds.length > 0) {
      setPlaylistVideoIds((prev) => (areArraysEqual(prev, meta.playlistIds) ? prev : meta.playlistIds));
    }

    if (meta.rawPlaylistIndex >= 0 && !restorationRef.current) {
      setPlaylistIndex(meta.rawPlaylistIndex);
    }

    if (meta.videoId && (meta.title || dur > 0)) {
      setPlaylistItemMetadata((prev) => {
        const existing = prev[meta.videoId] || {};
        const nextTitle = meta.title || existing.title;
        const nextDur = dur > 0 ? dur : existing.duration;
        if (existing.title === nextTitle && existing.duration === nextDur) {
          return prev;
        }
        return {
          ...prev,
          [meta.videoId]: {
            ...(nextTitle ? { title: nextTitle } : {}),
            ...(nextDur ? { duration: nextDur } : {}),
          },
        };
      });
    }

    return meta;
  }, []);

  /**
   * Executes exact playlist/video restoration steps with a single-flight lock.
   * Never calls loadPlaylist() without specifying the saved starting index.
   */
  const runRestorationStep = useCallback(
    (instance, explicitState = null) => {
      const target = restorationRef.current;
      if (!target || !instance || isOfflineRef.current) return;

      const currentState =
        typeof explicitState === 'number'
          ? explicitState
          : typeof instance.getPlayerState === 'function'
            ? instance.getPlayerState()
            : YT_STATE.UNSTARTED;

      const meta = readPlayerMetadata(instance);
      if (meta.playlistIds.length > 0) {
        setPlaylistVideoIds((prev) =>
          areArraysEqual(prev, meta.playlistIds) ? prev : meta.playlistIds
        );
      }

      if (target.mode === 'playlist') {
        const loadedIds = meta.playlistIds;

        // Wait for playlist array to load; if still empty on onReady, explicitly load/cue at saved index
        if (loadedIds.length === 0) {
          if (target.phase === 'pending') {
            target.phase = 'loading_playlist';
            const loaderFn = target.wasPlaying ? instance.loadPlaylist : instance.cuePlaylist;
            if (typeof loaderFn === 'function') {
              loaderFn.call(instance, {
                list: target.playlistId,
                listType: 'playlist',
                index: target.currentPlaylistIndex,
                startSeconds: target.currentTime,
              });
            }
          }
          return;
        }

        // Verify the intended video & index before seeking
        if (!target.indexVerified) {
          let desiredIndex = target.currentPlaylistIndex;

          if (target.currentVideoId) {
            if (loadedIds[desiredIndex] !== target.currentVideoId) {
              const foundIdx = loadedIds.indexOf(target.currentVideoId);
              if (foundIdx >= 0) {
                desiredIndex = foundIdx;
              } else {
                // Saved video is missing/removed from the playlist: do NOT silently fall back to index 0
                clearRestorationLock();
                setRestoreError(
                  'The previously playing video could not be located in this playlist. Retry or pick another video from the playlist.'
                );
                instance.pauseVideo?.();
                return;
              }
            }
          } else if (desiredIndex >= loadedIds.length) {
            clearRestorationLock();
            setRestoreError(
              'The saved playlist index is out of bounds. Select a video from the playlist or retry.'
            );
            instance.pauseVideo?.();
            return;
          }

          const actualIndex = meta.rawPlaylistIndex;
          const actualVideoMatches =
            !target.currentVideoId ||
            !meta.videoId ||
            meta.videoId === target.currentVideoId;

          if (actualIndex !== desiredIndex || !actualVideoMatches) {
            if (target.phase !== 'switching_index' || target.resolvedIndex !== desiredIndex) {
              target.phase = 'switching_index';
              target.resolvedIndex = desiredIndex;
              setPlaylistIndex(desiredIndex);

              // Prefer 0-based playVideoAt when playlist items are already loaded (avoids YouTube embed 1-based index off-by-one)
              if (typeof instance.playVideoAt === 'function') {
                instance.playVideoAt(desiredIndex);
              } else {
                const loaderFn = target.wasPlaying ? instance.loadPlaylist : instance.cuePlaylist;
                if (typeof loaderFn === 'function') {
                  loaderFn.call(instance, {
                    list: target.playlistId,
                    listType: 'playlist',
                    index: desiredIndex,
                    startSeconds: target.currentTime,
                  });
                }
              }
              return;
            }
            // Wait for YouTube to finish switching to desiredIndex
            return;
          }

          target.indexVerified = true;
          target.resolvedIndex = desiredIndex;
          setPlaylistIndex(desiredIndex);
        }
      }

      // Wait until player leaves UNSTARTED when switching playlist item or loading playlist
      if (
        currentState === YT_STATE.UNSTARTED &&
        (target.phase === 'switching_index' || target.phase === 'loading_playlist')
      ) {
        return;
      }

      if (!target.seekDone) {
        try {
          const currentPos = instance.getCurrentTime?.() || 0;
          if (target.currentTime > 0 && Math.abs(currentPos - target.currentTime) > 1.5) {
            instance.seekTo?.(target.currentTime, true);
            setCurrentTime(target.currentTime);
            if (target.wasPlaying && currentState !== YT_STATE.PLAYING) {
              pendingSeekVerifyRef.current = {
                videoId: target.currentVideoId || null,
                targetTime: target.currentTime,
                expiresAt: Date.now() + 6000,
              };
            }
          }
        } catch {
          // Ignore transient seek errors
        }
        target.seekDone = true;
      }

      if (!target.settingsApplied) {
        try {
          if (typeof target.playbackRate === 'number') {
            instance.setPlaybackRate?.(target.playbackRate);
            setPlaybackRateState(target.playbackRate);
          }
          if (typeof target.volume === 'number') {
            instance.setVolume?.(target.volume);
            setVolumeState(target.volume);
          }
          if (target.isMuted) {
            instance.mute?.();
            setIsMuted(true);
          } else {
            instance.unMute?.();
            setIsMuted(false);
          }
        } catch {
          // Ignore transient settings errors
        }
        target.settingsApplied = true;
      }

      try {
        if (target.wasPlaying) {
          if (currentState !== YT_STATE.PLAYING) {
            instance.playVideo?.();
          }
        } else if (currentState === YT_STATE.PLAYING || currentState === YT_STATE.BUFFERING) {
          instance.pauseVideo?.();
        }
      } catch {
        // Ignore
      }

      clearRestorationLock();
      syncPlaylistAndMeta(instance);
      captureAndSaveSnapshot({ forceState: target.wasPlaying ? YT_STATE.PLAYING : YT_STATE.PAUSED });
    },
    [clearRestorationLock, syncPlaylistAndMeta, captureAndSaveSnapshot]
  );

  // Activate restoration lock when a new restoreRequest token arrives
  useEffect(() => {
    if (!restoreRequest || !restoreRequest.token) return;
    if (processedRestoreTokenRef.current === restoreRequest.token) return;

    processedRestoreTokenRef.current = restoreRequest.token;
    setRestoreError(null);
    setIsRestoring(true);

    restorationRef.current = {
      ...restoreRequest,
      phase: 'pending',
      resolvedIndex: restoreRequest.currentPlaylistIndex,
      indexVerified: false,
      seekDone: false,
      settingsApplied: false,
    };

    if (restoreRequest.mode === 'playlist') {
      setPlaylistIndex(restoreRequest.currentPlaylistIndex);
    }

    // Safety fallback so a stalled network never leaves the restoration lock permanently stuck
    if (restorationTimerRef.current) clearTimeout(restorationTimerRef.current);
    restorationTimerRef.current = setTimeout(() => {
      if (restorationRef.current?.token === restoreRequest.token) {
        clearRestorationLock();
      }
    }, 8000);

    // If the single existing player is already ready without error, restore directly without creating a second player
    if (
      playerRef.current &&
      isReadyRef.current &&
      !hasErrorRef.current &&
      !isOfflineRef.current
    ) {
      runRestorationStep(playerRef.current);
    }
  }, [restoreRequest, clearRestorationLock, runRestorationStep]);

  const destroyPlayer = useCallback(() => {
    sessionIdRef.current += 1;
    isReadyRef.current = false;
    const instance = playerRef.current;
    playerRef.current = null;
    activeModeRef.current = null;
    activePlaylistRef.current = null;
    isLiveRef.current = false;
    if (instance && typeof instance.destroy === 'function') {
      try {
        instance.destroy();
      } catch {
        // Ignore destroy errors if iframe was already detached
      }
    }
    if (containerRef.current) {
      containerRef.current.innerHTML = '';
    }
  }, [containerRef]);

  // Initialize or update player when videoId or playlistId changes
  useEffect(() => {
    const targetMode = playlistId ? 'playlist' : videoId ? 'video' : null;
    if (!targetMode || !containerRef.current) {
      destroyPlayer();
      return undefined;
    }

    let cancelled = false;
    let autoplayCheckTimer = null;

    // Fast seamless switch inside single-video mode (Next Play Queue) without recreating the iframe
    if (
      targetMode === 'video' &&
      activeModeRef.current === 'video' &&
      playerRef.current &&
      !hasErrorRef.current &&
      typeof playerRef.current.loadVideoById === 'function' &&
      typeof playerRef.current.cueVideoById === 'function'
    ) {
      activeVideoIdRef.current = videoId;
      setCurrentActiveVideoId(videoId);
      setError(null);
      setRestoreError(null);
      setAutoplayBlocked(false);
      setCurrentTime(0);
      setDuration(0);
      setVideoTitle('');
      setIsLiveStream(false);
      isLiveRef.current = false;
      setPlayerState(YT_STATE.UNSTARTED);

      try {
        if (autoPlayRef.current) {
          playerRef.current.loadVideoById(videoId);
        } else {
          playerRef.current.cueVideoById(videoId);
        }
        return undefined;
      } catch {
        // Fall through to full recreation if loadVideoById fails
      }
    }

    // Keep active playlist player intact if playlistId did not change and there's no error/reload
    if (
      targetMode === 'playlist' &&
      activeModeRef.current === 'playlist' &&
      activePlaylistRef.current === playlistId &&
      playerRef.current &&
      !hasErrorRef.current
    ) {
      return undefined;
    }

    destroyPlayer();

    hasErrorRef.current = false;
    isReadyRef.current = false;
    isLiveRef.current = false;
    activeVideoIdRef.current = videoId || initialVideoId || null;
    setCurrentActiveVideoId(videoId || initialVideoId || null);
    setIsLoading(true);
    setIsReady(false);
    setError(null);
    setRestoreError(null);
    setAutoplayBlocked(false);
    setPlayerState(YT_STATE.UNSTARTED);
    setCurrentTime(0);
    setDuration(0);
    setVideoTitle('');
    setIsLiveStream(false);
    setPlaylistVideoIds([]);
    setPlaylistItemMetadata({});
    setPlaylistIndex(
      playlistId &&
        Number.isInteger(initialPlaylistIndexRef.current) &&
        initialPlaylistIndexRef.current >= 0
        ? initialPlaylistIndexRef.current
        : 0
    );

    loadYouTubeIFrameAPI()
      .then((YT) => {
        if (cancelled || !containerRef.current) return;

        const mySessionId = sessionIdRef.current;
        const container = containerRef.current;
        container.innerHTML = '';
        const mountEl = document.createElement('div');
        mountEl.className = 'w-full h-full';
        container.appendChild(mountEl);

        const origin =
          typeof window !== 'undefined' && window.location.protocol.startsWith('http')
            ? window.location.origin
            : undefined;

        const startIdx =
          restorationRef.current?.mode === 'playlist'
            ? restorationRef.current.currentPlaylistIndex
            : initialPlaylistIndexRef.current;
        const startSec =
          restorationRef.current?.currentTime ?? initialStartSecondsRef.current ?? 0;
        const shouldAutoPlay = restorationRef.current
          ? restorationRef.current.wasPlaying
          : autoPlayRef.current;

        const playerVars = {
          autoplay: shouldAutoPlay ? 1 : 0,
          playsinline: 1,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          enablejsapi: 1,
          ...(origin ? { origin } : {}),
          ...(startSec > 0 ? { start: Math.floor(startSec) } : {}),
          ...(playlistId
            ? {
                listType: 'playlist',
                list: playlistId,
                // YouTube's embed query parameter `index` is practically 1-based for listType=playlist URLs (0/omitted = 1st video, >0 = 1-based)
                ...(Number.isInteger(startIdx) && startIdx > 0 ? { index: startIdx + 1 } : {}),
              }
            : {}),
        };

        const playerConfig = {
          width: '100%',
          height: '100%',
          playerVars,
          events: {
            onReady: (event) => {
              if (sessionIdRef.current !== mySessionId) return;
              const instance = event.target;
              playerRef.current = instance;
              isReadyRef.current = true;
              setIsLoading(false);
              setIsReady(true);

              try {
                const dur = instance.getDuration?.() || 0;
                const vol = typeof instance.getVolume === 'function' ? instance.getVolume() : 100;
                const muted = typeof instance.isMuted === 'function' ? instance.isMuted() : false;
                const rate =
                  typeof instance.getPlaybackRate === 'function' ? instance.getPlaybackRate() : 1;
                const rates =
                  typeof instance.getAvailablePlaybackRates === 'function'
                    ? instance.getAvailablePlaybackRates()
                    : null;

                setDuration(dur);
                setVolumeState(vol);
                setIsMuted(muted);
                setPlaybackRateState(rate);
                if (Array.isArray(rates) && rates.length > 0) {
                  setAvailableRates(rates);
                }

                syncPlaylistAndMeta(instance);

                if (restorationRef.current) {
                  runRestorationStep(instance);
                } else {
                  if (autoPlayRef.current) {
                    instance.playVideo?.();
                  }
                  if (startSec > 0) {
                    const pos = instance.getCurrentTime?.() || 0;
                    if (Math.abs(pos - startSec) > 1.5) {
                      instance.seekTo?.(startSec, true);
                    }
                  }
                }
              } catch {
                // Ignore read errors if player was torn down mid-callback
              }

              if (shouldAutoPlay) {
                autoplayCheckTimer = setTimeout(() => {
                  if (sessionIdRef.current !== mySessionId || !playerRef.current) return;
                  try {
                    const state = playerRef.current.getPlayerState?.();
                    if (state === YT_STATE.UNSTARTED || state === YT_STATE.CUED) {
                      setAutoplayBlocked(true);
                    }
                  } catch {
                    // Ignore
                  }
                }, 1600);
              }
            },
            onStateChange: (event) => {
              if (sessionIdRef.current !== mySessionId) return;
              const nextState = event.data;
              setPlayerState(nextState);

              if (nextState === YT_STATE.PLAYING || nextState === YT_STATE.BUFFERING) {
                setAutoplayBlocked(false);
              }

              const instance = event.target;
              try {
                const dur = instance.getDuration?.() || 0;
                const pos = instance.getCurrentTime?.() || 0;
                if (dur > 0) setDuration(dur);
                setCurrentTime(pos);
                syncPlaylistAndMeta(instance);
              } catch {
                // Ignore
              }

              if (restorationRef.current) {
                runRestorationStep(instance, nextState);
              } else {
                if (nextState === YT_STATE.PLAYING && pendingSeekVerifyRef.current) {
                  const pending = pendingSeekVerifyRef.current;
                  pendingSeekVerifyRef.current = null;
                  if (Date.now() <= pending.expiresAt) {
                    try {
                      const activeVid = instance.getVideoData?.()?.video_id || null;
                      const posNow = instance.getCurrentTime?.() || 0;
                      if (
                        (!pending.videoId || !activeVid || pending.videoId === activeVid) &&
                        Math.abs(posNow - pending.targetTime) > 2.5
                      ) {
                        instance.seekTo?.(pending.targetTime, true);
                        setCurrentTime(pending.targetTime);
                      }
                    } catch {
                      // Ignore
                    }
                  }
                }
                if (
                  nextState === YT_STATE.PLAYING ||
                  nextState === YT_STATE.PAUSED ||
                  nextState === YT_STATE.CUED
                ) {
                  captureAndSaveSnapshot({ forceState: nextState });
                }
              }

              if (nextState === YT_STATE.ENDED) {
                const confirmedState =
                  typeof event.target?.getPlayerState === 'function'
                    ? event.target.getPlayerState()
                    : YT_STATE.ENDED;

                if (confirmedState === YT_STATE.ENDED) {
                  onVideoEndedRef.current?.();
                }
              }
            },
            onError: (event) => {
              if (sessionIdRef.current !== mySessionId) return;
              hasErrorRef.current = true;
              clearRestorationLock();
              setIsLoading(false);
              setAutoplayBlocked(false);
              setError({
                code: event.data,
                message: getYouTubeErrorMessage(event.data),
              });
            },
          },
        };

        if (!playlistId && videoId) {
          playerConfig.videoId = videoId;
        } else if (playlistId && initialVideoId && (!startIdx || startIdx === 0)) {
          playerConfig.videoId = initialVideoId;
        }

        activeModeRef.current = targetMode;
        activePlaylistRef.current = playlistId || null;
        playerRef.current = new YT.Player(mountEl, playerConfig);
      })
      .catch((loadErr) => {
        if (cancelled) return;
        hasErrorRef.current = true;
        clearRestorationLock();
        setIsLoading(false);
        setError({
          code: 'API_LOAD_FAILED',
          message: loadErr.message || 'Failed to load YouTube Player API.',
        });
      });

    return () => {
      cancelled = true;
      if (autoplayCheckTimer) clearTimeout(autoplayCheckTimer);
    };
  }, [
    videoId,
    playlistId,
    initialVideoId,
    reloadNonce,
    containerRef,
    destroyPlayer,
    syncPlaylistAndMeta,
    runRestorationStep,
    captureAndSaveSnapshot,
    clearRestorationLock,
  ]);

  // Ensure full cleanup on hook unmount
  useEffect(
    () => () => {
      clearRestorationLock();
      destroyPlayer();
    },
    [destroyPlayer, clearRestorationLock]
  );

  // Poll playback position and metadata gently while ready
  useEffect(() => {
    if (!isReady) return undefined;

    const intervalId = setInterval(() => {
      const instance = playerRef.current;
      if (!instance) return;

      try {
        const pos = instance.getCurrentTime?.();
        const dur = instance.getDuration?.();
        const muted = instance.isMuted?.();
        const vol = instance.getVolume?.();
        const rate = instance.getPlaybackRate?.();

        if (typeof pos === 'number' && !Number.isNaN(pos)) {
          setCurrentTime(pos);
        }
        if (typeof dur === 'number' && dur > 0) {
          setDuration(dur);
        }
        if (typeof muted === 'boolean') {
          setIsMuted(muted);
        }
        if (typeof vol === 'number' && !Number.isNaN(vol)) {
          setVolumeState(vol);
        }
        if (typeof rate === 'number' && !Number.isNaN(rate)) {
          setPlaybackRateState(rate);
        }

        syncPlaylistAndMeta(instance);
      } catch {
        // Ignore transient player reads
      }
    }, 500);

    return () => clearInterval(intervalId);
  }, [isReady, syncPlaylistAndMeta]);

  // Periodic playback state save every ~2 seconds while playing
  useEffect(() => {
    if (!isReady || playerState !== YT_STATE.PLAYING || isOffline) return undefined;

    const saveInterval = setInterval(() => {
      captureAndSaveSnapshot();
    }, 2000);

    return () => clearInterval(saveInterval);
  }, [isReady, playerState, isOffline, captureAndSaveSnapshot]);

  // Save immediately when switching between Cinema Mode and Listener Mode
  useEffect(() => {
    if (!isReady || isOffline) return;
    captureAndSaveSnapshot();
  }, [isListenerMode, isReady, isOffline, captureAndSaveSnapshot]);

  // Save before tab hides or unloads
  useEffect(() => {
    if (!isReady) return undefined;

    const handleVisibility = () => {
      if (document.hidden) {
        captureAndSaveSnapshot();
      }
    };

    const handlePageExit = () => {
      captureAndSaveSnapshot();
    };

    const handleWindowOffline = () => {
      captureAndSaveSnapshot({ allowWhileOffline: true });
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);
    window.addEventListener('offline', handleWindowOffline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageExit);
      window.removeEventListener('beforeunload', handlePageExit);
      window.removeEventListener('offline', handleWindowOffline);
    };
  }, [isReady, captureAndSaveSnapshot]);

  const play = useCallback(() => {
    playerRef.current?.playVideo?.();
  }, []);

  const pause = useCallback(() => {
    captureAndSaveSnapshot({ forceState: YT_STATE.PAUSED });
    playerRef.current?.pauseVideo?.();
  }, [captureAndSaveSnapshot]);

  const pauseForOffline = useCallback(() => {
    // Capture live playback state BEFORE pausing or setting offline state
    const snapshot = captureAndSaveSnapshot({ allowWhileOffline: true });
    playerRef.current?.pauseVideo?.();
    return snapshot || lastValidSnapshotRef.current;
  }, [captureAndSaveSnapshot]);

  const togglePlayPause = useCallback(() => {
    const instance = playerRef.current;
    if (!instance) return;
    try {
      const state = instance.getPlayerState?.();
      if (state === YT_STATE.PLAYING) {
        captureAndSaveSnapshot({ forceState: YT_STATE.PAUSED });
        instance.pauseVideo?.();
      } else {
        instance.playVideo?.();
      }
    } catch {
      // Ignore
    }
  }, [captureAndSaveSnapshot]);

  const setVolume = useCallback(
    (nextVolume) => {
      const clamped = Math.max(0, Math.min(100, Math.round(nextVolume)));
      const instance = playerRef.current;
      if (!instance) return;

      try {
        if (clamped > 0 && instance.isMuted?.()) {
          instance.unMute?.();
          setIsMuted(false);
        }
        instance.setVolume?.(clamped);
        setVolumeState(clamped);
        captureAndSaveSnapshot();
      } catch {
        // Ignore
      }
    },
    [captureAndSaveSnapshot]
  );

  const toggleMute = useCallback(() => {
    const instance = playerRef.current;
    if (!instance) return;

    try {
      if (instance.isMuted?.()) {
        instance.unMute?.();
        setIsMuted(false);
      } else {
        instance.mute?.();
        setIsMuted(true);
      }
      captureAndSaveSnapshot();
    } catch {
      // Ignore
    }
  }, [captureAndSaveSnapshot]);

  const setPlaybackRate = useCallback(
    (rate) => {
      const instance = playerRef.current;
      if (!instance) return;

      try {
        instance.setPlaybackRate?.(rate);
        setPlaybackRateState(rate);
        captureAndSaveSnapshot();
      } catch {
        // Ignore
      }
    },
    [captureAndSaveSnapshot]
  );

  const seekTo = useCallback((seconds) => {
    const instance = playerRef.current;
    if (!instance || !Number.isFinite(seconds) || seconds < 0) return;
    try {
      instance.seekTo?.(seconds, true);
    } catch {
      // Ignore
    }
  }, []);

  const playVideoAt = useCallback((index) => {
    const instance = playerRef.current;
    if (!instance || !Number.isInteger(index) || index < 0) return;

    hasErrorRef.current = false;
    setError(null);
    setRestoreError(null);
    setPlaylistIndex(index);

    try {
      if (typeof instance.playVideoAt === 'function') {
        instance.playVideoAt(index);
      } else if (typeof instance.loadPlaylist === 'function' && activePlaylistRef.current) {
        instance.loadPlaylist({
          list: activePlaylistRef.current,
          listType: 'playlist',
          index,
          startSeconds: 0,
        });
      }
    } catch {
      // Ignore
    }
  }, []);

  const reloadPlayer = useCallback(() => {
    hasErrorRef.current = true;
    setError(null);
    setRestoreError(null);
    setReloadNonce((prev) => prev + 1);
  }, []);

  return {
    isLoading,
    isReady,
    playerState,
    error,
    restoreError,
    isRestoring,
    autoplayBlocked,
    currentTime,
    duration,
    volume,
    isMuted,
    playbackRate,
    availableRates,
    videoTitle,
    currentActiveVideoId,
    isLiveStream,
    playlistVideoIds,
    playlistIndex,
    playlistItemMetadata,
    playlistInfo: { index: playlistIndex, total: playlistVideoIds.length },
    lastValidSnapshotRef,
    play,
    pause,
    pauseForOffline,
    togglePlayPause,
    setVolume,
    toggleMute,
    setPlaybackRate,
    seekTo,
    playVideoAt,
    reloadPlayer,
    captureAndSaveSnapshot,
  };
}
