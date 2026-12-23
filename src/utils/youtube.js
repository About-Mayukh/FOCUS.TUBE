/**
 * YouTube URL validation, video/playlist ID extraction, and player helpers.
 * Supports official YouTube watch, youtu.be, shorts, embed, live, and playlist URLs.
 */

export const YOUTUBE_VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
export const YOUTUBE_PLAYLIST_ID_REGEX = /^[a-zA-Z0-9_-]{2,100}$/;
export const MAX_QUEUE_SIZE = 5;

const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

/**
 * Parses and validates any pasted YouTube link into one of:
 * - { ok: true, kind: 'video', videoId, canonicalUrl }
 * - { ok: true, kind: 'playlist', playlistId, videoId, canonicalUrl }
 * - { ok: false, error }
 *
 * @param {string} rawInput
 */
export function parseYouTubeUrl(rawInput) {
  const trimmed = typeof rawInput === 'string' ? rawInput.trim() : '';

  if (!trimmed) {
    return {
      ok: false,
      error: 'Please paste a YouTube video link to begin.',
    };
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed);
  const candidateUrl = hasScheme ? trimmed : `https://${trimmed}`;

  let parsed;
  try {
    parsed = new URL(candidateUrl);
  } catch {
    return {
      ok: false,
      error: 'That does not look like a valid URL. Try a link like https://youtu.be/dQw4w9WgXcQ.',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Only http:// and https:// YouTube links are supported.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    return {
      ok: false,
      error: 'Please enter a valid YouTube link (youtube.com or youtu.be).',
    };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);

  // Extract optional video ID across watch, youtu.be, shorts, embed, and live formats
  let rawVideoId = '';
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    rawVideoId = segments[0] || '';
  } else {
    const firstSegment = (segments[0] || '').toLowerCase();
    if (firstSegment === 'watch') {
      rawVideoId = parsed.searchParams.get('v') || '';
    } else if (firstSegment === 'shorts' || firstSegment === 'embed' || firstSegment === 'live') {
      rawVideoId = segments[1] || '';
    } else if (parsed.searchParams.get('v')) {
      rawVideoId = parsed.searchParams.get('v') || '';
    }
  }

  const validVideoId = YOUTUBE_VIDEO_ID_REGEX.test(rawVideoId) ? rawVideoId : null;

  // Detect playlist URLs containing list=PLAYLIST_ID
  const listParam = parsed.searchParams.get('list');
  if (listParam !== null) {
    if (!YOUTUBE_PLAYLIST_ID_REGEX.test(listParam)) {
      return {
        ok: false,
        error: 'The playlist ID in that link appears invalid.',
      };
    }

    return {
      ok: true,
      kind: 'playlist',
      playlistId: listParam,
      videoId: validVideoId,
      canonicalUrl: buildYouTubePlaylistUrl(listParam, validVideoId),
    };
  }

  if ((segments[0] || '').toLowerCase() === 'playlist') {
    return {
      ok: false,
      error: 'Playlist link is missing a valid list parameter.',
    };
  }

  if (!rawVideoId) {
    return {
      ok: false,
      error: 'Could not find a video ID in that link. Try a watch, youtu.be, shorts, live, or embed URL.',
    };
  }

  if (!validVideoId) {
    return {
      ok: false,
      error: 'The YouTube video ID in that link appears incomplete or invalid.',
    };
  }

  return {
    ok: true,
    kind: 'video',
    videoId: validVideoId,
    canonicalUrl: buildYouTubeWatchUrl(validVideoId),
  };
}

/**
 * Validates a single YouTube video URL (including /live/VIDEO_ID and premieres)
 * and extracts its 11-character video ID.
 *
 * @param {string} rawInput
 * @returns {{ ok: true, videoId: string, canonicalUrl: string } | { ok: false, error: string }}
 */
export function extractYouTubeVideoId(rawInput) {
  const result = parseYouTubeUrl(rawInput);
  if (!result.ok) return result;

  if (result.kind === 'playlist') {
    if (result.videoId) {
      return {
        ok: true,
        videoId: result.videoId,
        canonicalUrl: buildYouTubeWatchUrl(result.videoId),
      };
    }
    return {
      ok: false,
      error: 'Playlist-only links cannot be added to the individual queue. Paste a single video link.',
    };
  }

  return {
    ok: true,
    videoId: result.videoId,
    canonicalUrl: result.canonicalUrl,
  };
}

/**
 * Builds a clean canonical YouTube watch URL from a video ID.
 * @param {string} videoId
 * @returns {string}
 */
export function buildYouTubeWatchUrl(videoId) {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

/**
 * Builds a clean canonical YouTube playlist URL.
 * @param {string} playlistId
 * @param {string | null} [videoId]
 * @returns {string}
 */
export function buildYouTubePlaylistUrl(playlistId, videoId = null) {
  if (videoId && YOUTUBE_VIDEO_ID_REGEX.test(videoId)) {
    return `https://www.youtube.com/watch?v=${videoId}&list=${playlistId}`;
  }
  return `https://www.youtube.com/playlist?list=${playlistId}`;
}

/**
 * Maps official YouTube IFrame Player API onError codes to user-friendly messages.
 * Reference: https://developers.google.com/youtube/iframe_api_reference#onError
 *
 * @param {number} code
 * @returns {string}
 */
export function getYouTubeErrorMessage(code) {
  switch (code) {
    case 2:
      return 'Invalid YouTube video ID or request parameter. Please check the URL and try again.';
    case 5:
      return 'This video cannot be played in your current HTML5 player. Try another browser or video.';
    case 100:
      return 'This video is unavailable. It may have been removed or set to private.';
    case 101:
    case 150:
      return 'Embedding is disabled by the video owner. FOCUS.TUBE respects YouTube playback restrictions.';
    default:
      return 'Unable to play this video right now. Please check the link or try another video.';
  }
}

/**
 * Formats seconds into M:SS or H:MM:SS for playback display.
 *
 * @param {number} totalSeconds
 * @returns {string}
 */
export function formatPlaybackTime(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '0:00';
  }

  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;

  const paddedSeconds = String(seconds).padStart(2, '0');
  if (hours > 0) {
    const paddedMinutes = String(minutes).padStart(2, '0');
    return `${hours}:${paddedMinutes}:${paddedSeconds}`;
  }

  return `${minutes}:${paddedSeconds}`;
}
