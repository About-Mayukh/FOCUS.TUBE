import { useCallback, useEffect, useRef, useState } from 'react';
import { Navbar } from './components/Navbar';
import { VideoInput } from './components/VideoInput';
import { CinemaPlayer } from './components/CinemaPlayer';
import { SettingsPanel } from './components/SettingsPanel';
import { PlaylistConfirmation } from './components/PlaylistConfirmation';
import { SessionRecoveryModal } from './components/SessionRecoveryModal';
import { OfflineScreen } from './components/OfflineScreen';
import { CosmicBackground } from './components/CosmicBackground';
import { DeveloperDetails } from './components/DeveloperDetails';
import { UpdateCentreModal } from './components/UpdateCentreModal';
import { isElectron } from './utils/platform';
import { useAuthorizedPlayback } from './hooks/useAuthorizedPlayback';
import { createAuthorizedAdProvider } from './utils/authorizedAdProvider';
import { MAX_QUEUE_SIZE, parseYouTubeUrl } from './utils/youtube';
import {
  DEFAULT_INACTIVITY_MS,
  clearSavedUrl,
  clearStoredQueue,
  loadLastUrl,
  loadPlaybackState,
  loadQueue,
  loadSettings,
  saveLastUrl,
  savePlaybackState,
  saveQueue,
  saveSettings,
} from './utils/storage';

export function App({ inactivityTimeoutMs = DEFAULT_INACTIVITY_MS }) {
  const [settings, setSettings] = useState(() => loadSettings());

  // Restore saved URL, individual queue, and canonical playback state
  const [savedUrl, setSavedUrl] = useState(() =>
    loadSettings().rememberLastVideo ? loadLastUrl() : ''
  );
  const [urlInput, setUrlInput] = useState(() =>
    loadSettings().rememberLastVideo ? loadLastUrl() : ''
  );
  const [inputError, setInputError] = useState('');

  const [queue, setQueue] = useState(() => loadQueue());
  const [queueComplete, setQueueComplete] = useState(false);

  const [initialSavedPlayback] = useState(() => loadPlaybackState());

  // For saved playlists on reopen/refresh, show the "Continue where you left off?" prompt on Home Screen
  const [recoveryPromptState, setRecoveryPromptState] = useState(() =>
    initialSavedPlayback?.mode === 'playlist' ? initialSavedPlayback : null
  );

  // For saved single-video sessions, restore paused/cued without auto-starting playback
  const [activeVideoId, setActiveVideoId] = useState(() =>
    initialSavedPlayback?.mode === 'video' ? initialSavedPlayback.currentVideoId : null
  );
  const [playlistMode, setPlaylistMode] = useState(null);
  const [autoPlayOnLoad, setAutoPlayOnLoad] = useState(false);

  const restoreTokenRef = useRef(0);
  const [initialRestoreRequest, setInitialRestoreRequest] = useState(() =>
    initialSavedPlayback?.mode === 'video' && initialSavedPlayback.currentTime > 0
      ? { ...initialSavedPlayback, wasPlaying: false, token: 1 }
      : null
  );

  const [pendingPlaylist, setPendingPlaylist] = useState(null);
  const [isListenerMode, setIsListenerMode] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isUpdateCentreOpen, setIsUpdateCentreOpen] = useState(false);
  const [hasPendingUpdate, setHasPendingUpdate] = useState(false);

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineOverlayVisible, setOfflineOverlayVisible] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const { adState, startAuthorizedAd, skipAuthorizedAd, cancelAuthorizedAd } =
    useAuthorizedPlayback();

  // Persist individual 5-video queue whenever it changes
  useEffect(() => {
    saveQueue(queue);
  }, [queue]);

  // Apply local-only theme preference on startup and whenever changed
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = settings.theme || 'midnight';
    }
  }, [settings.theme]);

  // Monitor browser online / offline events without deleting saved playback state
  useEffect(() => {
    const handleOffline = () => {
      setIsOnline(false);
      setOfflineOverlayVisible(true);
    };

    const handleOnline = () => {
      // Do NOT hide overlay or auto-restart video; show Retry button instead
      setIsOnline(true);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const handleUrlChange = useCallback((value) => {
    setUrlInput(value);
    setInputError('');
  }, []);

  const handleClearInput = useCallback(() => {
    setUrlInput('');
    setInputError('');
  }, []);

  const handlePlaySubmit = useCallback(
    (rawUrl) => {
      const result = parseYouTubeUrl(rawUrl);
      if (!result.ok) {
        setInputError(result.error);
        return;
      }

      if (result.kind === 'playlist') {
        setInputError('');
        setPendingPlaylist(result);
        return;
      }

      setInputError('');
      setRecoveryPromptState(null);
      setInitialRestoreRequest(null);
      setPlaylistMode(null);
      setQueueComplete(false);
      setAutoPlayOnLoad(true);
      setActiveVideoId(result.videoId);
      setIsListenerMode(false);

      savePlaybackState({
        mode: 'video',
        playlistId: null,
        currentVideoId: result.videoId,
        currentPlaylistIndex: 0,
        currentTime: 0,
        wasPlaying: true,
        playbackRate: 1,
        volume: 100,
        isMuted: false,
      });

      if (settings.rememberLastVideo) {
        saveLastUrl(result.canonicalUrl);
        setSavedUrl(result.canonicalUrl);
        setUrlInput(result.canonicalUrl);
      }
    },
    [settings.rememberLastVideo]
  );

  const handleAddToQueue = useCallback(
    (rawUrl) => {
      const result = parseYouTubeUrl(rawUrl);
      if (!result.ok) {
        return { ok: false, error: result.error };
      }

      if (result.kind === 'playlist') {
        setPendingPlaylist(result);
        return {
          ok: false,
          error: 'Playlist detected — confirm in the prompt if you want to play the playlist.',
        };
      }

      if (queue.length >= MAX_QUEUE_SIZE) {
        return {
          ok: false,
          error: `Your Next Play queue is full (${MAX_QUEUE_SIZE}/${MAX_QUEUE_SIZE}). Remove a video or clear the queue first.`,
        };
      }

      if (activeVideoId && result.videoId === activeVideoId && !playlistMode) {
        return {
          ok: false,
          error: 'This video is currently playing.',
        };
      }

      if (queue.some((item) => item.videoId === result.videoId)) {
        return {
          ok: false,
          error: 'This video is already in your Next Play queue.',
        };
      }

      setQueue((prev) => [
        ...prev,
        {
          videoId: result.videoId,
          canonicalUrl: result.canonicalUrl,
        },
      ]);
      setQueueComplete(false);

      return { ok: true };
    },
    [queue, activeVideoId, playlistMode]
  );

  const handleAddToQueueFromHome = useCallback(
    (rawUrl) => {
      const parsed = parseYouTubeUrl(rawUrl);
      const res = handleAddToQueue(rawUrl);
      if (!res.ok) {
        if (parsed.ok && parsed.kind === 'playlist') {
          setInputError('');
          return;
        }
        setInputError(res.error);
        return;
      }

      setInputError('');
      setUrlInput('');
    },
    [handleAddToQueue]
  );

  const handleRemoveFromQueue = useCallback((videoIdToRemove) => {
    setQueue((prev) => prev.filter((item) => item.videoId !== videoIdToRemove));
  }, []);

  const handleClearQueue = useCallback(() => {
    setQueue([]);
    setQueueComplete(false);
    clearStoredQueue();
  }, []);

  const handlePlayQueuedNow = useCallback(() => {
    if (queue.length === 0) return;
    const [first, ...rest] = queue;
    setQueue(rest);
    setRecoveryPromptState(null);
    setInitialRestoreRequest(null);
    setPlaylistMode(null);
    setQueueComplete(false);
    setAutoPlayOnLoad(true);
    setActiveVideoId(first.videoId);
    setIsListenerMode(false);
  }, [queue]);

  const handleAdvanceQueue = useCallback(() => {
    if (playlistMode) return;

    if (queue.length === 0) {
      setQueueComplete(true);
      return;
    }

    const [nextItem, ...remaining] = queue;
    setQueue(remaining);
    setQueueComplete(false);
    setInitialRestoreRequest(null);
    setAutoPlayOnLoad(true);
    setActiveVideoId(nextItem.videoId);

    savePlaybackState({
      mode: 'video',
      playlistId: null,
      currentVideoId: nextItem.videoId,
      currentPlaylistIndex: 0,
      currentTime: 0,
      wasPlaying: true,
      playbackRate: 1,
      volume: 100,
      isMuted: false,
    });

    if (settings.rememberLastVideo) {
      saveLastUrl(nextItem.canonicalUrl);
      setSavedUrl(nextItem.canonicalUrl);
      setUrlInput(nextItem.canonicalUrl);
    }
  }, [playlistMode, queue, settings.rememberLastVideo]);

  const handleConfirmPlaylist = useCallback(() => {
    if (!pendingPlaylist) return;
    cancelAuthorizedAd();
    setRecoveryPromptState(null);
    setInitialRestoreRequest(null);
    setQueueComplete(false);
    setAutoPlayOnLoad(true);
    setActiveVideoId(null);
    setPlaylistMode({
      playlistId: pendingPlaylist.playlistId,
      initialVideoId: pendingPlaylist.videoId || null,
      initialIndex: 0,
      startSeconds: 0,
    });
    savePlaybackState({
      mode: 'playlist',
      playlistId: pendingPlaylist.playlistId,
      currentVideoId: pendingPlaylist.videoId || null,
      currentPlaylistIndex: 0,
      currentTime: 0,
      wasPlaying: true,
      playbackRate: 1,
      volume: 100,
      isMuted: false,
    });
    setPendingPlaylist(null);
    setInputError('');
  }, [pendingPlaylist, cancelAuthorizedAd]);

  const handleCancelPlaylist = useCallback(() => {
    setPendingPlaylist(null);
  }, []);

  const handleResumeSavedPlaylist = useCallback(() => {
    const saved = recoveryPromptState || loadPlaybackState();
    if (!saved || saved.mode !== 'playlist' || !saved.playlistId) return;

    restoreTokenRef.current += 1;
    setRecoveryPromptState(null);
    setQueueComplete(false);
    setAutoPlayOnLoad(true);
    setActiveVideoId(null);
    setPlaylistMode({
      playlistId: saved.playlistId,
      initialVideoId: saved.currentVideoId || null,
      initialIndex: saved.currentPlaylistIndex,
      startSeconds: saved.currentTime,
    });
    setInitialRestoreRequest({
      ...saved,
      wasPlaying: true,
      token: restoreTokenRef.current,
    });
  }, [recoveryPromptState]);

  const handleStartPlaylistFromBeginning = useCallback(() => {
    const saved = recoveryPromptState || loadPlaybackState();
    if (!saved || saved.mode !== 'playlist' || !saved.playlistId) return;

    setRecoveryPromptState(null);
    setInitialRestoreRequest(null);
    setQueueComplete(false);
    setAutoPlayOnLoad(true);
    setActiveVideoId(null);
    setPlaylistMode({
      playlistId: saved.playlistId,
      initialVideoId: null,
      initialIndex: 0,
      startSeconds: 0,
    });
    savePlaybackState({
      mode: 'playlist',
      playlistId: saved.playlistId,
      currentVideoId: null,
      currentPlaylistIndex: 0,
      currentTime: 0,
      wasPlaying: true,
      playbackRate: saved.playbackRate || 1,
      volume: saved.volume ?? 100,
      isMuted: Boolean(saved.isMuted),
    });
  }, [recoveryPromptState]);

  const handleDismissRecovery = useCallback(() => {
    // Leave user on Home Screen WITHOUT deleting saved state in localStorage
    setRecoveryPromptState(null);
  }, []);

  const handleExitPlaylist = useCallback(() => {
    cancelAuthorizedAd();
    setInitialRestoreRequest(null);
    setPlaylistMode(null);
    setActiveVideoId(null);
    setIsListenerMode(false);
  }, [cancelAuthorizedAd]);

  const handleChangeVideo = useCallback(
    (nextVideoId, canonicalUrl) => {
      cancelAuthorizedAd();
      setRecoveryPromptState(null);
      setInitialRestoreRequest(null);
      setPlaylistMode(null);
      setQueueComplete(false);
      setAutoPlayOnLoad(true);
      setActiveVideoId(nextVideoId);
      setIsListenerMode(false);

      savePlaybackState({
        mode: 'video',
        playlistId: null,
        currentVideoId: nextVideoId,
        currentPlaylistIndex: 0,
        currentTime: 0,
        wasPlaying: true,
        playbackRate: 1,
        volume: 100,
        isMuted: false,
      });

      if (settings.rememberLastVideo) {
        saveLastUrl(canonicalUrl);
        setSavedUrl(canonicalUrl);
        setUrlInput(canonicalUrl);
      }
    },
    [settings.rememberLastVideo, cancelAuthorizedAd]
  );

  const handleBackHome = useCallback(() => {
    cancelAuthorizedAd();
    setInitialRestoreRequest(null);
    setActiveVideoId(null);
    setPlaylistMode(null);
    setIsListenerMode(false);
  }, [cancelAuthorizedAd]);

  const handleUpdateSettings = useCallback((nextSettings) => {
    setSettings(nextSettings);
    saveSettings(nextSettings);

    if (!nextSettings.rememberLastVideo) {
      clearSavedUrl();
      setSavedUrl('');
    }
  }, []);

  const handleClearSavedVideo = useCallback(() => {
    clearSavedUrl();
    setSavedUrl('');
    if (!activeVideoId && !playlistMode) {
      setUrlInput('');
    }
  }, [activeVideoId, playlistMode]);

  const handlePreviewAuthorizedAd = useCallback(
    ({ skippable, durationSeconds, skipAfterSeconds }) => {
      const provider = createAuthorizedAdProvider({
        durationSeconds,
        skippable,
        skipAfterSeconds,
      });
      startAuthorizedAd(provider);
    },
    [startAuthorizedAd]
  );

  const handleRetryOnline = useCallback(() => {
    if (!isOnline) return;
    setOfflineOverlayVisible(false);
  }, [isOnline]);

  const isInPlayer = Boolean(activeVideoId || playlistMode);

  return (
    <div className="min-h-screen bg-[#080808] text-zinc-100 flex flex-col">
      <OfflineScreen
        visible={offlineOverlayVisible}
        isOnline={isOnline}
        onRetry={handleRetryOnline}
      />

      {!isInPlayer ? (
        <div
          className={
            offlineOverlayVisible
              ? 'hidden'
              : 'relative min-h-screen flex flex-col overflow-x-hidden'
          }
        >
          <CosmicBackground />
          <div className="relative z-10 min-h-screen flex flex-col">
            <Navbar
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenUpdateCentre={isElectron() ? () => setIsUpdateCentreOpen(true) : undefined}
              hasPendingUpdate={hasPendingUpdate}
            />
            <VideoInput
              urlInput={urlInput}
              onUrlChange={handleUrlChange}
              onSubmit={handlePlaySubmit}
              onAddToQueueFromInput={handleAddToQueueFromHome}
              onClear={handleClearInput}
              error={inputError}
              hasSavedUrl={Boolean(savedUrl && urlInput === savedUrl)}
              queue={queue}
              queueComplete={queueComplete}
              onAddToQueue={handleAddToQueue}
              onRemoveFromQueue={handleRemoveFromQueue}
              onClearQueue={handleClearQueue}
              onPlayQueuedNow={handlePlayQueuedNow}
            />
            <DeveloperDetails />
          </div>
        </div>
      ) : (
        <CinemaPlayer
          videoId={activeVideoId}
          playlistMode={playlistMode}
          autoPlayOnLoad={autoPlayOnLoad}
          initialRestoreRequest={initialRestoreRequest}
          cinemaMode={settings.defaultCinemaMode}
          isListenerMode={isListenerMode}
          adState={adState}
          queue={queue}
          queueComplete={queueComplete}
          isOfflineVisible={offlineOverlayVisible}
          inactivityTimeoutMs={inactivityTimeoutMs}
          onSkipAd={skipAuthorizedAd}
          onToggleListenerMode={() => setIsListenerMode((prev) => !prev)}
          onExitListenerMode={() => setIsListenerMode(false)}
          onChangeVideo={handleChangeVideo}
          onDetectPlaylist={setPendingPlaylist}
          onExitPlaylist={handleExitPlaylist}
          onAddToQueue={handleAddToQueue}
          onRemoveFromQueue={handleRemoveFromQueue}
          onClearQueue={handleClearQueue}
          onAdvanceQueue={handleAdvanceQueue}
          onBackHome={handleBackHome}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />
      )}

      <PlaylistConfirmation
        pendingPlaylist={pendingPlaylist}
        onConfirm={handleConfirmPlaylist}
        onCancel={handleCancelPlaylist}
      />

      <SessionRecoveryModal
        savedState={recoveryPromptState}
        onResume={handleResumeSavedPlaylist}
        onStartFromBeginning={handleStartPlaylistFromBeginning}
        onDismiss={handleDismissRecovery}
      />

      <SettingsPanel
        isOpen={isSettingsOpen}
        settings={settings}
        hasSavedVideo={Boolean(savedUrl)}
        queueCount={queue.length}
        isInPlayer={isInPlayer}
        onClose={() => setIsSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onClearSavedVideo={handleClearSavedVideo}
        onClearQueue={handleClearQueue}
        onPreviewAuthorizedAd={handlePreviewAuthorizedAd}
        onOpenUpdateCentre={isElectron() ? () => setIsUpdateCentreOpen(true) : undefined}
      />

      {isElectron() && (
        <UpdateCentreModal
          isOpen={isUpdateCentreOpen}
          onClose={() => setIsUpdateCentreOpen(false)}
          onStatusChange={(next) =>
            setHasPendingUpdate(next?.status === 'available' || next?.status === 'downloaded')
          }
        />
      )}
    </div>
  );
}

export default App;
