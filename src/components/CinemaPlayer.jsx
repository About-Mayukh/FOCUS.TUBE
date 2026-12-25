import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ListVideo,
  Loader2,
  Play,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import { YT_STATE, useYouTubePlayer } from '../hooks/useYouTubePlayer';
import { loadPlaybackState } from '../utils/storage';
import {
  buildYouTubePlaylistUrl,
  buildYouTubeWatchUrl,
  parseYouTubeUrl,
} from '../utils/youtube';
import { PlayerControls } from './PlayerControls';
import { ListenerModeScreen } from './ListenerModeScreen';
import { AuthorizedAdScreen } from './AuthorizedAdScreen';
import { NextPlayQueue } from './NextPlayQueue';
import { PlaylistPanel } from './PlaylistPanel';
import { InactivityManager } from './InactivityManager';
import { ExitConfirmationModal } from './ExitConfirmationModal';

/**
 * Dedicated distraction-free cinema player screen.
 * Integrates Playlist Mode display, Next Play Queue, 45-minute inactivity auto-pause,
 * live stream support, Listener Mode, and exact offline playback restoration.
 */
export function CinemaPlayer({
  videoId,
  playlistMode,
  autoPlayOnLoad = true,
  initialRestoreRequest = null,
  cinemaMode,
  isListenerMode,
  adState,
  queue = [],
  queueComplete = false,
  isOfflineVisible = false,
  inactivityTimeoutMs,
  onSkipAd,
  onToggleListenerMode,
  onExitListenerMode,
  onChangeVideo,
  onDetectPlaylist,
  onExitPlaylist,
  onAddToQueue,
  onRemoveFromQueue,
  onClearQueue,
  onAdvanceQueue,
  onBackHome,
  onOpenSettings,
  bagVideoIds = [],
  onAddToBag,
  onPlaybackTelemetryChange,
}) {
  const fullscreenContainerRef = useRef(null);
  const playerMountRef = useRef(null);
  const restoreCounterRef = useRef(100);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isChangeOpen, setIsChangeOpen] = useState(false);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(
    () => Boolean(playlistMode) || queue.length > 0
  );
  const [sideTab, setSideTab] = useState(() => (playlistMode ? 'playlist' : 'queue'));
  const [nextUrlInput, setNextUrlInput] = useState('');
  const [nextUrlError, setNextUrlError] = useState('');
  const [isPausedByInactivity, setIsPausedByInactivity] = useState(false);
  const [activitySignal, setActivitySignal] = useState(0);
  const [offlineRestoreRequest, setOfflineRestoreRequest] = useState(null);
  const [pendingExitAction, setPendingExitAction] = useState(null);
  const exitConfirmLockRef = useRef(false);

  const activeRestoreRequest = offlineRestoreRequest || initialRestoreRequest;

  const bumpActivity = useCallback(() => {
    setActivitySignal((prev) => prev + 1);
  }, []);

  const handleVideoEnded = useCallback(() => {
    if (playlistMode) {
      // In Playlist Mode, YouTube handles sequential playlist playback natively.
      return;
    }
    onAdvanceQueue?.();
  }, [playlistMode, onAdvanceQueue]);

  const {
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
    playlistInfo,
    lastValidSnapshotRef,
    play,
    pause,
    pauseForOffline,
    togglePlayPause,
    setVolume,
    toggleMute,
    setPlaybackRate,
    playVideoAt,
    reloadPlayer,
    captureAndSaveSnapshot,
  } = useYouTubePlayer({
    containerRef: playerMountRef,
    videoId,
    playlistId: playlistMode?.playlistId || null,
    initialVideoId: playlistMode?.initialVideoId || null,
    initialPlaylistIndex: playlistMode?.initialIndex ?? 0,
    initialStartSeconds: playlistMode?.startSeconds ?? 0,
    autoPlay: autoPlayOnLoad,
    isOffline: isOfflineVisible,
    isListenerMode,
    restoreRequest: activeRestoreRequest,
    onVideoEnded: handleVideoEnded,
  });

  // Switch side panel tab cleanly when entering/exiting Playlist Mode or adding to queue
  useEffect(() => {
    if (playlistMode) {
      setIsSidePanelOpen(true);
      setSideTab('playlist');
    } else {
      setSideTab('queue');
    }
  }, [playlistMode]);

  useEffect(() => {
    if (!playlistMode && (queue.length > 0 || queueComplete)) {
      setIsSidePanelOpen(true);
    }
  }, [playlistMode, queue.length, queueComplete]);

  // Handle offline pause (snapshot first) and exact single-flight restoration on Retry
  const prevOfflineRef = useRef(isOfflineVisible);
  useEffect(() => {
    const wasOffline = prevOfflineRef.current;
    prevOfflineRef.current = isOfflineVisible;

    if (!wasOffline && isOfflineVisible) {
      if (isReady) {
        pauseForOffline();
      }
      return;
    }

    if (wasOffline && !isOfflineVisible) {
      const saved = lastValidSnapshotRef.current || loadPlaybackState();
      if (saved) {
        restoreCounterRef.current += 1;
        setOfflineRestoreRequest({
          ...saved,
          token: restoreCounterRef.current,
        });
      }
      if (error) {
        reloadPlayer();
      }
    }
  }, [isOfflineVisible, isReady, error, pauseForOffline, reloadPlayer, lastValidSnapshotRef]);

  // Pause main video if an authorized ad starts
  useEffect(() => {
    if (adState?.isActive && isReady) {
      pause();
    }
  }, [adState?.isActive, isReady, pause]);

  // Report live playback telemetry cleanly for desktop XP/streak & heartbeat tracking
  useEffect(() => {
    if (typeof onPlaybackTelemetryChange !== 'function') return undefined;
    const resolvedVideoId = currentActiveVideoId || videoId || null;
    const isActuallyPlaying =
      playerState === YT_STATE.PLAYING &&
      isReady &&
      !error &&
      !isOfflineVisible &&
      !adState?.isActive;

    onPlaybackTelemetryChange({
      isPlaying: isActuallyPlaying,
      isPausedByInactivity,
      activeVideoId: resolvedVideoId,
      activeTitle: videoTitle || '',
    });
    return undefined;
  }, [
    onPlaybackTelemetryChange,
    playerState,
    isReady,
    error,
    isOfflineVisible,
    adState?.isActive,
    isPausedByInactivity,
    currentActiveVideoId,
    videoId,
    videoTitle,
  ]);

  useEffect(() => {
    return () => {
      onPlaybackTelemetryChange?.({
        isPlaying: false,
        isPausedByInactivity: false,
        activeVideoId: null,
        activeTitle: '',
      });
    };
  }, [onPlaybackTelemetryChange]);

  // Reset inactivity pause & any stale exit modal when switching to a new video or playlist
  useEffect(() => {
    setIsPausedByInactivity(false);
    setPendingExitAction(null);
    exitConfirmLockRef.current = false;
  }, [videoId, playlistMode]);

  // Dismiss exit confirmation cleanly if offline overlay appears
  useEffect(() => {
    if (isOfflineVisible) {
      setPendingExitAction(null);
    }
  }, [isOfflineVisible]);

  const fullscreenSupported =
    typeof document !== 'undefined' &&
    Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const activeElement =
        document.fullscreenElement || document.webkitFullscreenElement || null;
      setIsFullscreen(Boolean(activeElement));
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    bumpActivity();
    const container = fullscreenContainerRef.current;
    if (!container) return;

    try {
      const currentFs = document.fullscreenElement || document.webkitFullscreenElement;
      if (!currentFs) {
        if (container.requestFullscreen) {
          await container.requestFullscreen();
        } else if (container.webkitRequestFullscreen) {
          await container.webkitRequestFullscreen();
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        await document.webkitExitFullscreen();
      }
    } catch {
      // Browser or device denied fullscreen; fail gracefully
    }
  }, [bumpActivity]);

  // Keyboard shortcuts: L (Listener Mode), Space (Play/Pause), Escape
  useEffect(() => {
    const handleKeyDown = (event) => {
      const target = event.target;
      const tagName = target?.tagName?.toLowerCase();
      const isTyping =
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        target?.isContentEditable;

      if (isTyping || isOfflineVisible || pendingExitAction) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === 'l' || event.key === 'L') {
        event.preventDefault();
        bumpActivity();
        onToggleListenerMode();
        return;
      }

      if (event.code === 'Space' || event.key === ' ') {
        if (tagName === 'button' || tagName === 'a') return;
        event.preventDefault();
        bumpActivity();
        togglePlayPause();
        return;
      }

      if (event.key === 'Escape') {
        const currentFs = document.fullscreenElement || document.webkitFullscreenElement;
        if (currentFs) return;
        if (isListenerMode) {
          event.preventDefault();
          bumpActivity();
          onExitListenerMode();
        } else if (isChangeOpen) {
          setIsChangeOpen(false);
          setNextUrlError('');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isListenerMode,
    isChangeOpen,
    isOfflineVisible,
    pendingExitAction,
    onToggleListenerMode,
    onExitListenerMode,
    togglePlayPause,
    bumpActivity,
  ]);

  const handleCopyLink = useCallback(async () => {
    bumpActivity();
    const url = playlistMode
      ? buildYouTubePlaylistUrl(playlistMode.playlistId, currentActiveVideoId || playlistMode.initialVideoId)
      : buildYouTubeWatchUrl(videoId);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }, [videoId, playlistMode, currentActiveVideoId, bumpActivity]);

  const handleSwitchVideoSubmit = (event) => {
    event.preventDefault();
    const result = parseYouTubeUrl(nextUrlInput);
    if (!result.ok) {
      setNextUrlError(result.error);
      return;
    }

    if (result.kind === 'playlist') {
      setNextUrlError('');
      setNextUrlInput('');
      setIsChangeOpen(false);
      onDetectPlaylist?.(result);
      return;
    }

    setNextUrlError('');
    setNextUrlInput('');
    setIsChangeOpen(false);
    onChangeVideo(result.videoId, result.canonicalUrl);
  };

  const handleInactivityTimeout = useCallback(() => {
    pause();
    setIsPausedByInactivity(true);
  }, [pause]);

  const handleResumeFromInactivity = useCallback(() => {
    setIsPausedByInactivity(false);
    bumpActivity();
    play();
  }, [play, bumpActivity]);

  const handleRetryRestoration = useCallback(() => {
    const saved = lastValidSnapshotRef.current || loadPlaybackState();
    if (!saved) return;
    restoreCounterRef.current += 1;
    setOfflineRestoreRequest({
      ...saved,
      token: restoreCounterRef.current,
    });
  }, [lastValidSnapshotRef]);

  const handleRequestExitPlaylist = useCallback(() => {
    bumpActivity();
    if (!playlistMode) return;
    setPendingExitAction((prev) => prev || 'playlist');
  }, [bumpActivity, playlistMode]);

  const handleRequestBackHome = useCallback(() => {
    bumpActivity();
    if (!videoId && !playlistMode) {
      onBackHome();
      return;
    }
    setPendingExitAction((prev) => prev || 'home');
  }, [bumpActivity, videoId, playlistMode, onBackHome]);

  const handleCancelExit = useCallback(() => {
    bumpActivity();
    setPendingExitAction(null);
  }, [bumpActivity]);

  const handleConfirmExit = useCallback(() => {
    if (exitConfirmLockRef.current || !pendingExitAction) return;
    exitConfirmLockRef.current = true;
    const action = pendingExitAction;
    setPendingExitAction(null);

    // Save current video ID, playlist ID, playlist index, and timestamp right before leaving
    captureAndSaveSnapshot({ allowWhileOffline: true });

    if (action === 'playlist') {
      onExitPlaylist();
    } else {
      onBackHome();
    }
  }, [pendingExitAction, captureAndSaveSnapshot, onExitPlaylist, onBackHome]);

  const backgroundClass = cinemaMode ? 'bg-black' : 'bg-[#080808]';
  const showManualResumeBanner =
    !isListenerMode &&
    !error &&
    !restoreError &&
    !isRestoring &&
    !adState?.isActive &&
    !isPausedByInactivity &&
    (autoplayBlocked ||
      (!autoPlayOnLoad && (playerState === YT_STATE.CUED || playerState === YT_STATE.UNSTARTED)));

  return (
    <div
      ref={fullscreenContainerRef}
      className={`relative min-h-screen w-full ${backgroundClass} flex flex-col justify-center px-3 sm:px-6 py-4 sm:py-6 transition-colors duration-300 ${
        isOfflineVisible ? 'hidden' : ''
      }`}
    >
      {/* Playlist Mode Header Banner (outside player) */}
      {!isListenerMode && playlistMode && (
        <div className="w-full max-w-[1400px] mx-auto mb-3 px-1 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm text-blue-300">
            <ListVideo className="w-4 h-4 text-blue-400 shrink-0" />
            <span className="font-medium">Playlist Mode</span>
            <span className="text-zinc-500">·</span>
            <span className="text-zinc-300 truncate max-w-[220px] sm:max-w-md">
              {videoTitle || playlistMode.playlistId}
            </span>
            {playlistInfo.total > 0 && (
              <span className="text-xs text-zinc-500 tabular-nums">
                ({playlistInfo.index + 1}/{playlistInfo.total})
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main layout: Video stays dominant; collapsible playlist or queue sits beside on desktop or below on mobile */}
      <div
        className={`w-full mx-auto transition-all ${
          isSidePanelOpen && !isListenerMode
            ? 'max-w-[1520px] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-4 items-start'
            : 'max-w-[1400px]'
        }`}
      >
        <div className="min-w-0">
          {/* 16:9 YouTube Player Viewport (kept mounted at 1x1px during Listener Mode so audio never reloads or obscures UI) */}
          <div
            className={
              isListenerMode
                ? 'fixed bottom-0 left-0 w-px h-px overflow-hidden opacity-0 pointer-events-none z-0'
                : 'relative w-full aspect-video rounded-xl sm:rounded-2xl overflow-hidden bg-black border border-zinc-900 shadow-2xl opacity-100'
            }
          >
            <div ref={playerMountRef} className="w-full h-full" />

            {(isLoading || isRestoring) && !error && (
              <div className="absolute inset-0 z-10 bg-black/95 flex flex-col items-center justify-center gap-3 text-zinc-400">
                <Loader2 className="w-7 h-7 animate-spin text-blue-400" />
                <p className="text-xs sm:text-sm tracking-wide">
                  {isRestoring ? 'Restoring playback position…' : 'Loading player…'}
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="absolute inset-0 z-10 bg-[#0b0b0b] flex flex-col items-center justify-center p-6 text-center"
              >
                <div className="w-11 h-11 rounded-full bg-rose-950/60 border border-rose-900/60 flex items-center justify-center text-rose-400 mb-4">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <h2 className="text-base sm:text-lg font-medium text-zinc-100 mb-2">
                  Unable to play this video
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 max-w-md mb-6 leading-relaxed">
                  {error.message}
                  {playlistMode && playlistVideoIds.length > 0
                    ? ' You can select another video from the playlist panel.'
                    : ''}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsChangeOpen(true)}
                    className="h-10 px-4 rounded-lg bg-blue-500/90 hover:bg-blue-500 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                  >
                    Try Another Link
                  </button>
                  <button
                    type="button"
                    onClick={onBackHome}
                    className="h-10 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back Home</span>
                  </button>
                </div>
              </div>
            )}

            <AuthorizedAdScreen adState={adState} onSkip={onSkipAd} />
          </div>

          {/* Restoration failure notice (never silently jumps to first video) */}
          {!isListenerMode && restoreError && (
            <div
              role="alert"
              className="liquid-glass-panel mt-3 rounded-2xl border-rose-400/30 bg-rose-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-rose-100"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                <span>{restoreError}</span>
              </div>
              <button
                type="button"
                onClick={handleRetryRestoration}
                className="liquid-glass-btn h-8 px-3 rounded-full text-xs text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Queue complete notification outside player */}
          {!isListenerMode && queueComplete && queue.length === 0 && !playlistMode && (
            <div
              role="status"
              className="liquid-glass-panel mt-3 rounded-2xl border-emerald-300/25 bg-emerald-500/12 px-4 py-2.5 flex items-center gap-2 text-xs sm:text-sm text-emerald-100"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
              <span>Your queue is complete!</span>
            </div>
          )}

          {/* Autoplay blocked / session-restored manual Play prompt OUTSIDE the iframe */}
          {showManualResumeBanner && (
            <div className="liquid-glass-panel mt-3 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-zinc-100">
              <span>
                {!autoPlayOnLoad
                  ? 'Session restored. Press Play when you are ready to watch.'
                  : 'Browser autoplay was paused. Press Play to begin playback.'}
              </span>
              <button
                type="button"
                onClick={() => {
                  bumpActivity();
                  play();
                }}
                className="liquid-glass-blue h-8 px-3.5 rounded-full text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Start Playback</span>
              </button>
            </div>
          )}

          {/* Custom controls outside the embedded player */}
          {!isListenerMode && (
            <PlayerControls
              isFullscreen={isFullscreen}
              fullscreenSupported={fullscreenSupported}
              isListenerMode={isListenerMode}
              isQueueOpen={isSidePanelOpen}
              queueCount={queue.length}
              playlistMode={playlistMode}
              copied={copied}
              isChangeOpen={isChangeOpen}
              isBagSaved={Boolean(
                (currentActiveVideoId || videoId) &&
                  bagVideoIds.includes(currentActiveVideoId || videoId)
              )}
              onSaveToBag={
                typeof onAddToBag === 'function' && (currentActiveVideoId || videoId)
                  ? () => {
                      const targetId = currentActiveVideoId || videoId;
                      onAddToBag({
                        videoId: targetId,
                        canonicalUrl: buildYouTubeWatchUrl(targetId),
                        title: videoTitle || `Video ${targetId}`,
                      });
                    }
                  : undefined
              }
              onToggleFullscreen={handleToggleFullscreen}
              onToggleChangeVideo={() => {
                bumpActivity();
                setIsChangeOpen((prev) => !prev);
                setNextUrlError('');
              }}
              onCopyLink={handleCopyLink}
              onBackHome={handleRequestBackHome}
              onToggleListenerMode={() => {
                bumpActivity();
                onToggleListenerMode();
              }}
              onToggleQueue={() => {
                bumpActivity();
                setIsSidePanelOpen((prev) => !prev);
              }}
              onExitPlaylist={handleRequestExitPlaylist}
            />
          )}

          {/* Inline Change Video form */}
          {!isListenerMode && isChangeOpen && (
            <div className="mt-3 px-1">
              <form
                onSubmit={handleSwitchVideoSubmit}
                noValidate
                className="liquid-glass-panel rounded-[22px] p-4"
              >
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-medium text-zinc-100">
                    Switch to another YouTube video or playlist
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsChangeOpen(false);
                      setNextUrlError('');
                    }}
                    aria-label="Close change video panel"
                    className="text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="url"
                    inputMode="url"
                    autoFocus
                    value={nextUrlInput}
                    onChange={(e) => {
                      setNextUrlInput(e.target.value);
                      if (nextUrlError) setNextUrlError('');
                    }}
                    placeholder="Paste a new YouTube link..."
                    aria-label="New YouTube video URL"
                    className="liquid-glass-inset flex-1 h-11 px-3.5 rounded-xl text-sm text-white placeholder:text-zinc-300/55 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="liquid-glass-blue h-11 px-5 rounded-full text-white text-sm font-medium cursor-pointer shrink-0"
                  >
                    Load Video
                  </button>
                </div>

                {nextUrlError && (
                  <p role="alert" className="mt-2 text-xs text-rose-200">
                    {nextUrlError}
                  </p>
                )}
              </form>
            </div>
          )}

          {/* Subtle footer shortcut hint & settings access */}
          {!isListenerMode && (
            <div className="mt-3 px-1 flex items-center justify-between text-[11px] text-zinc-600">
              <span className="hidden sm:inline">
                Shortcuts: <kbd className="px-1 py-0.5 rounded bg-zinc-900 text-zinc-400">L</kbd>{' '}
                Listener Mode ·{' '}
                <kbd className="px-1 py-0.5 rounded bg-zinc-900 text-zinc-400">Space</kbd> Play/Pause
              </span>
              <span className="sm:hidden">FOCUS.TUBE Cinema</span>
              <button
                type="button"
                onClick={() => {
                  bumpActivity();
                  onOpenSettings();
                }}
                aria-label="Open settings"
                className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Settings</span>
              </button>
            </div>
          )}
        </div>

        {/* Dedicated Playlist Panel or Next Play Queue Panel (strictly kept separate) */}
        {!isListenerMode && isSidePanelOpen && (
          <div className="space-y-3">
            {playlistMode && (
              <div className="flex items-center gap-2 px-1">
                <button
                  type="button"
                  onClick={() => setSideTab('playlist')}
                  className={`h-8 px-3 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    sideTab === 'playlist'
                      ? 'bg-blue-500/20 border-blue-300/40 text-blue-100'
                      : 'bg-white/[0.04] border-white/[0.1] text-zinc-300 hover:text-white'
                  }`}
                >
                  Playlist ({playlistVideoIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('queue')}
                  className={`h-8 px-3 rounded-full text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                    sideTab === 'queue'
                      ? 'bg-blue-500/20 border-blue-300/40 text-blue-100'
                      : 'bg-white/[0.04] border-white/[0.1] text-zinc-300 hover:text-white'
                  }`}
                >
                  <span>Queue</span>
                  <span
                    aria-label={sideTab === 'playlist' ? 'Queue count' : undefined}
                    className="tabular-nums"
                  >
                    ({queue.length}/5)
                  </span>
                </button>
              </div>
            )}

            {playlistMode && sideTab === 'playlist' ? (
              <PlaylistPanel
                playlistId={playlistMode.playlistId}
                videoIds={playlistVideoIds}
                currentIndex={playlistIndex}
                metadataByVideoId={playlistItemMetadata}
                onSelectVideoAt={(idx) => {
                  bumpActivity();
                  playVideoAt(idx);
                }}
              />
            ) : (
              <NextPlayQueue
                activeVideoId={currentActiveVideoId || videoId}
                activeVideoTitle={videoTitle}
                isLiveStream={isLiveStream}
                playlistMode={playlistMode}
                queue={queue}
                queueComplete={queueComplete}
                onAddToQueue={(url) => {
                  bumpActivity();
                  return onAddToQueue(url);
                }}
                onRemoveFromQueue={(id) => {
                  bumpActivity();
                  onRemoveFromQueue(id);
                }}
                onClearQueue={() => {
                  bumpActivity();
                  onClearQueue();
                }}
              />
            )}
          </div>
        )}
      </div>

      {/* Listener Mode pure-black audio view */}
      {isListenerMode && (
        <ListenerModeScreen
          activeVideoId={currentActiveVideoId || videoId}
          activeVideoTitle={videoTitle}
          isLiveStream={isLiveStream}
          playlistMode={playlistMode}
          playlistVideoIds={playlistVideoIds}
          playlistIndex={playlistIndex}
          playlistItemMetadata={playlistItemMetadata}
          onSelectPlaylistVideoAt={(idx) => {
            bumpActivity();
            playVideoAt(idx);
          }}
          queue={queue}
          queueComplete={queueComplete}
          playerState={playerState}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          isMuted={isMuted}
          playbackRate={playbackRate}
          availableRates={availableRates}
          isFullscreen={isFullscreen}
          fullscreenSupported={fullscreenSupported}
          onTogglePlayPause={() => {
            bumpActivity();
            togglePlayPause();
          }}
          onVolumeChange={(vol) => {
            bumpActivity();
            setVolume(vol);
          }}
          onToggleMute={() => {
            bumpActivity();
            toggleMute();
          }}
          onPlaybackRateChange={(rate) => {
            bumpActivity();
            setPlaybackRate(rate);
          }}
          onToggleFullscreen={handleToggleFullscreen}
          onExitListenerMode={() => {
            bumpActivity();
            onExitListenerMode();
          }}
          onAddToQueue={(url) => {
            bumpActivity();
            return onAddToQueue(url);
          }}
          onRemoveFromQueue={(id) => {
            bumpActivity();
            onRemoveFromQueue(id);
          }}
          onClearQueue={() => {
            bumpActivity();
            onClearQueue();
          }}
          onExitPlaylist={handleRequestExitPlaylist}
          onBackHome={handleRequestBackHome}
        />
      )}

      {/* Accidental-exit protection dialog (Exit Playlist / Go to Home) */}
      <ExitConfirmationModal
        action={isOfflineVisible ? null : pendingExitAction}
        onConfirm={handleConfirmExit}
        onCancel={handleCancelExit}
      />

      {/* 45-Minute Inactivity Auto-Pause (active in both Cinema Mode & Listener Mode) */}
      <InactivityManager
        isActive={!isOfflineVisible && !error}
        isPausedByInactivity={isPausedByInactivity}
        timeoutMs={inactivityTimeoutMs}
        activitySignal={activitySignal}
        onInactivityTimeout={handleInactivityTimeout}
        onResume={handleResumeFromInactivity}
      />
    </div>
  );
}
