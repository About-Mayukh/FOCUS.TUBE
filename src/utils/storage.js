import {
  MAX_QUEUE_SIZE,
  YOUTUBE_PLAYLIST_ID_REGEX,
  YOUTUBE_VIDEO_ID_REGEX,
  buildYouTubeWatchUrl,
} from './youtube';

/**
 * Local storage helpers for non-sensitive preferences, queue persistence,
 * and the canonical FocusTube playback-state manager.
 * All restored values are strictly validated before use.
 */

const SETTINGS_KEY = 'focustube_settings_v1';
const LAST_URL_KEY = 'focustube_last_url_v1';
const QUEUE_KEY = 'focustube_queue_v2';
const SESSION_KEY = 'focustube_session_v2';
const PLAYBACK_STATE_KEY = 'focustube_playback_state_v3';
const DESKTOP_TELEMETRY_KEY = 'focustube_desktop_telemetry_v1';
const XP_OUTBOX_KEY = 'focustube_xp_outbox_v1';
const BAG_KEY = 'focustube_bag_v1';

export const DEFAULT_INACTIVITY_MS = 45 * 60 * 1000;

export const VALID_THEMES = ['midnight', 'obsidian', 'aurora'];

export const DEFAULT_SETTINGS = {
  defaultCinemaMode: true,
  rememberLastVideo: true,
  theme: 'midnight',
};

/**
 * Reads saved settings safely from localStorage.
 * Theme preference always stays local to the device and is never synced externally.
 * @returns {{ defaultCinemaMode: boolean, rememberLastVideo: boolean, theme: string }}
 */
export function loadSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS };
    return {
      defaultCinemaMode:
        typeof parsed.defaultCinemaMode === 'boolean'
          ? parsed.defaultCinemaMode
          : DEFAULT_SETTINGS.defaultCinemaMode,
      rememberLastVideo:
        typeof parsed.rememberLastVideo === 'boolean'
          ? parsed.rememberLastVideo
          : DEFAULT_SETTINGS.rememberLastVideo,
      theme: VALID_THEMES.includes(parsed.theme)
        ? parsed.theme
        : DEFAULT_SETTINGS.theme,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Persists user settings to localStorage.
 * @param {{ defaultCinemaMode: boolean, rememberLastVideo: boolean }} settings
 */
export function saveSettings(settings) {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

/**
 * Reads the last pasted YouTube URL from localStorage.
 * @returns {string}
 */
export function loadLastUrl() {
  try {
    const val = window.localStorage.getItem(LAST_URL_KEY) || '';
    return typeof val === 'string' && val.startsWith('https://') ? val : '';
  } catch {
    return '';
  }
}

/**
 * Saves the last pasted YouTube URL to localStorage.
 * @param {string} url
 */
export function saveLastUrl(url) {
  try {
    if (url) {
      window.localStorage.setItem(LAST_URL_KEY, url);
    } else {
      window.localStorage.removeItem(LAST_URL_KEY);
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

/**
 * Removes the saved URL from localStorage.
 */
export function clearSavedUrl() {
  try {
    window.localStorage.removeItem(LAST_URL_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}

/**
 * Validates and restores the individual Next Play queue from localStorage.
 * Rejects malformed items, enforces unique valid 11-char video IDs, and caps at MAX_QUEUE_SIZE.
 * @returns {Array<{ videoId: string, canonicalUrl: string }>}
 */
export function loadQueue() {
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set();
    const validated = [];

    for (const item of parsed) {
      const videoId = item && typeof item.videoId === 'string' ? item.videoId.trim() : '';
      if (!YOUTUBE_VIDEO_ID_REGEX.test(videoId) || seen.has(videoId)) {
        continue;
      }
      seen.add(videoId);
      validated.push({
        videoId,
        canonicalUrl: buildYouTubeWatchUrl(videoId),
      });
      if (validated.length >= MAX_QUEUE_SIZE) break;
    }

    return validated;
  } catch {
    return [];
  }
}

/**
 * Saves the individual Next Play queue to localStorage.
 * @param {Array<{ videoId: string, canonicalUrl: string }>} queue
 */
export function saveQueue(queue) {
  try {
    if (!Array.isArray(queue) || queue.length === 0) {
      window.localStorage.removeItem(QUEUE_KEY);
      return;
    }
    const sanitized = queue
      .filter((item) => item && YOUTUBE_VIDEO_ID_REGEX.test(item.videoId))
      .slice(0, MAX_QUEUE_SIZE)
      .map((item) => ({
        videoId: item.videoId,
        canonicalUrl: buildYouTubeWatchUrl(item.videoId),
      }));
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage errors gracefully
  }
}

/**
 * Clears the persisted Next Play queue.
 */
export function clearStoredQueue() {
  try {
    window.localStorage.removeItem(QUEUE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Validates and normalizes a playback state snapshot.
 * Returns null if the state does not contain a valid videoId or playlistId.
 *
 * @param {unknown} rawState
 * @returns {{
 *   mode: 'playlist' | 'video',
 *   playlistId: string | null,
 *   currentVideoId: string | null,
 *   currentPlaylistIndex: number,
 *   currentTime: number,
 *   wasPlaying: boolean,
 *   playbackRate: number,
 *   volume: number,
 *   isMuted: boolean,
 *   updatedAt: number,
 * } | null}
 */
export function sanitizePlaybackState(rawState) {
  if (!rawState || typeof rawState !== 'object') return null;

  const playlistId =
    typeof rawState.playlistId === 'string' &&
    YOUTUBE_PLAYLIST_ID_REGEX.test(rawState.playlistId)
      ? rawState.playlistId
      : null;

  const currentVideoId =
    typeof rawState.currentVideoId === 'string' &&
    YOUTUBE_VIDEO_ID_REGEX.test(rawState.currentVideoId)
      ? rawState.currentVideoId
      : null;

  if (!playlistId && !currentVideoId) return null;

  const mode = rawState.mode === 'playlist' && playlistId ? 'playlist' : playlistId ? 'playlist' : 'video';

  const rawIndex = Number(rawState.currentPlaylistIndex);
  const currentPlaylistIndex =
    mode === 'playlist' && Number.isInteger(rawIndex) && rawIndex >= 0 ? rawIndex : 0;

  const rawTime = Number(rawState.currentTime);
  const currentTime = Number.isFinite(rawTime) && rawTime >= 0 ? rawTime : 0;

  const rawRate = Number(rawState.playbackRate);
  const playbackRate =
    Number.isFinite(rawRate) && rawRate >= 0.25 && rawRate <= 4 ? rawRate : 1;

  const rawVol = Number(rawState.volume);
  const volume = Number.isFinite(rawVol) ? Math.max(0, Math.min(100, Math.round(rawVol))) : 100;

  return {
    mode,
    playlistId,
    currentVideoId,
    currentPlaylistIndex,
    currentTime,
    wasPlaying: Boolean(rawState.wasPlaying),
    playbackRate,
    volume,
    isMuted: Boolean(rawState.isMuted),
    updatedAt: Number.isFinite(Number(rawState.updatedAt)) ? Number(rawState.updatedAt) : Date.now(),
  };
}

/**
 * Loads the canonical saved playback state from localStorage.
 * Falls back to legacy `focustube_session_v2` if v3 state is not yet stored.
 */
export function loadPlaybackState() {
  try {
    const rawV3 = window.localStorage.getItem(PLAYBACK_STATE_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3);
      return sanitizePlaybackState(parsed);
    }

    // Legacy v2 migration support
    const legacySession = loadSessionState();
    if (legacySession.playlist) {
      return sanitizePlaybackState({
        mode: 'playlist',
        playlistId: legacySession.playlist.playlistId,
        currentVideoId: legacySession.playlist.initialVideoId,
        currentPlaylistIndex: 0,
        currentTime: 0,
        wasPlaying: false,
      });
    }

    if (legacySession.currentVideoId) {
      return sanitizePlaybackState({
        mode: 'video',
        playlistId: null,
        currentVideoId: legacySession.currentVideoId,
        currentPlaylistIndex: 0,
        currentTime: 0,
        wasPlaying: false,
      });
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Saves the canonical playback state to localStorage.
 * Never writes invalid or empty states over valid saved state unless explicitly cleared.
 */
export function savePlaybackState(state) {
  try {
    const sanitized = sanitizePlaybackState(state);
    if (!sanitized) return false;
    window.localStorage.setItem(PLAYBACK_STATE_KEY, JSON.stringify(sanitized));
    // Also mirror minimal session fields for backwards compatibility
    saveSessionState({
      currentVideoId: sanitized.mode === 'video' ? sanitized.currentVideoId : null,
      playlist:
        sanitized.mode === 'playlist' && sanitized.playlistId
          ? {
              playlistId: sanitized.playlistId,
              initialVideoId: sanitized.currentVideoId,
            }
          : null,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Clears all persisted playback state (called on explicit Exit / Back Home).
 */
export function clearPlaybackState() {
  try {
    window.localStorage.removeItem(PLAYBACK_STATE_KEY);
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Restores the last active video ID or playlist mode info safely from localStorage.
 * @returns {{ currentVideoId: string | null, playlist: { playlistId: string, initialVideoId: string | null } | null }}
 */
export function loadSessionState() {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return { currentVideoId: null, playlist: null };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { currentVideoId: null, playlist: null };
    }

    const currentVideoId =
      typeof parsed.currentVideoId === 'string' &&
      YOUTUBE_VIDEO_ID_REGEX.test(parsed.currentVideoId)
        ? parsed.currentVideoId
        : null;

    let playlist = null;
    if (
      parsed.playlist &&
      typeof parsed.playlist === 'object' &&
      typeof parsed.playlist.playlistId === 'string' &&
      YOUTUBE_PLAYLIST_ID_REGEX.test(parsed.playlist.playlistId)
    ) {
      const initialVideoId =
        typeof parsed.playlist.initialVideoId === 'string' &&
        YOUTUBE_VIDEO_ID_REGEX.test(parsed.playlist.initialVideoId)
          ? parsed.playlist.initialVideoId
          : null;
      playlist = {
        playlistId: parsed.playlist.playlistId,
        initialVideoId,
      };
    }

    return { currentVideoId, playlist };
  } catch {
    return { currentVideoId: null, playlist: null };
  }
}

/**
 * Persists the current video ID and optional playlist mode metadata.
 * @param {{ currentVideoId: string | null, playlist: { playlistId: string, initialVideoId?: string | null } | null }} session
 */
export function saveSessionState(session) {
  try {
    const hasVideo =
      session?.currentVideoId && YOUTUBE_VIDEO_ID_REGEX.test(session.currentVideoId);
    const hasPlaylist =
      session?.playlist?.playlistId &&
      YOUTUBE_PLAYLIST_ID_REGEX.test(session.playlist.playlistId);

    if (!hasVideo && !hasPlaylist) {
      window.localStorage.removeItem(SESSION_KEY);
      return;
    }

    window.localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        currentVideoId: hasVideo ? session.currentVideoId : null,
        playlist: hasPlaylist
          ? {
              playlistId: session.playlist.playlistId,
              initialVideoId:
                session.playlist.initialVideoId &&
                YOUTUBE_VIDEO_ID_REGEX.test(session.playlist.initialVideoId)
                  ? session.playlist.initialVideoId
                  : null,
            }
          : null,
      })
    );
  } catch {
    // Ignore storage errors gracefully
  }
}


function generateLocalUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Loads persistent desktop installation ID & telemetry privacy choice (Desktop only).
 */
export function loadDesktopTelemetryState() {
  try {
    const raw = window.localStorage.getItem(DESKTOP_TELEMETRY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && UUID_REGEX.test(parsed.installId || '')) {
        const consent = ['pending', 'accepted', 'declined'].includes(parsed.consentStatus)
          ? parsed.consentStatus
          : 'pending';
        return {
          installId: parsed.installId,
          consentStatus: consent,
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : null,
        };
      }
    }
  } catch {
    // Fall through to fresh state
  }

  const initial = {
    installId: generateLocalUuid(),
    consentStatus: 'pending',
    updatedAt: null,
  };
  saveDesktopTelemetryState(initial);
  return initial;
}

export function saveDesktopTelemetryState(nextState) {
  try {
    if (!nextState || !UUID_REGEX.test(nextState.installId || '')) return;
    window.localStorage.setItem(DESKTOP_TELEMETRY_KEY, JSON.stringify(nextState));
  } catch {
    // Ignore storage errors gracefully
  }
}

/**
 * Offline-safe XP chunk outbox: stores pending idempotent watch chunks locally
 * until acknowledged by Supabase, preventing duplicate XP across retries/reconnects.
 */
export function loadXpOutbox() {
  try {
    const raw = window.localStorage.getItem(XP_OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.idempotencyKey === 'string' &&
          item.idempotencyKey.length >= 8 &&
          typeof item.eligibleSeconds === 'number' &&
          item.eligibleSeconds > 0
      )
      .slice(0, 100);
  } catch {
    return [];
  }
}

export function saveXpOutbox(items) {
  try {
    if (!Array.isArray(items) || items.length === 0) {
      window.localStorage.removeItem(XP_OUTBOX_KEY);
      return;
    }
    window.localStorage.setItem(XP_OUTBOX_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // Ignore storage errors gracefully
  }
}

/**
 * Local-only Saved Videos ("Bag") storage.
 * STRICT PRIVACY: Never uploaded to Supabase or synchronized across devices.
 * Strictly separate from Next Play Queue (`focustube_queue_v2`).
 */
export function loadBagVideos() {
  try {
    const raw = window.localStorage.getItem(BAG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set();
    const cleaned = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const vid = typeof item.videoId === 'string' ? item.videoId.trim() : '';
      if (!YOUTUBE_VIDEO_ID_REGEX.test(vid) || seen.has(vid)) continue;
      seen.add(vid);
      cleaned.push({
        videoId: vid,
        canonicalUrl: buildYouTubeWatchUrl(vid),
        title: typeof item.title === 'string' ? item.title.trim().slice(0, 180) : '',
        thumbnailUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        savedAt: typeof item.savedAt === 'number' ? item.savedAt : Date.now(),
      });
    }
    return cleaned;
  } catch {
    return [];
  }
}

export function saveBagVideos(items) {
  try {
    const safe = Array.isArray(items)
      ? items.filter((item) => item && YOUTUBE_VIDEO_ID_REGEX.test(item.videoId))
      : [];
    window.localStorage.setItem(BAG_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage errors gracefully
  }
}
