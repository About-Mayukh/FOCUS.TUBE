import { describe, expect, it } from 'vitest';
import {
  buildYouTubeWatchUrl,
  extractYouTubeVideoId,
  formatPlaybackTime,
  getYouTubeErrorMessage,
  parseYouTubeUrl,
} from '../utils/youtube';
import { loadQueue, loadSessionState } from '../utils/storage';

describe('extractYouTubeVideoId & parseYouTubeUrl', () => {
  it('extracts video ID from standard watch URLs', () => {
    const res = extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=45s');
    expect(res).toEqual({
      ok: true,
      videoId: 'dQw4w9WgXcQ',
      canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    });
  });

  it('extracts video ID from youtu.be short URLs', () => {
    const res = extractYouTubeVideoId('https://youtu.be/M7lc1UVf-VE?si=xyz123');
    expect(res).toEqual({
      ok: true,
      videoId: 'M7lc1UVf-VE',
      canonicalUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    });
  });

  it('extracts video ID from YouTube Shorts URLs', () => {
    const res = extractYouTubeVideoId('https://www.youtube.com/shorts/aqz-KE-bpKQ');
    expect(res).toEqual({
      ok: true,
      videoId: 'aqz-KE-bpKQ',
      canonicalUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    });
  });

  it('extracts video ID from YouTube embed URLs', () => {
    const res = extractYouTubeVideoId('https://www.youtube.com/embed/jNQXAC9IVRw');
    expect(res).toEqual({
      ok: true,
      videoId: 'jNQXAC9IVRw',
      canonicalUrl: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    });
  });

  it('accepts mobile and schemeless YouTube URLs', () => {
    const res = extractYouTubeVideoId('m.youtube.com/watch?v=9bZkp7q19f0');
    expect(res.ok).toBe(true);
    expect(res.videoId).toBe('9bZkp7q19f0');
  });

  it('detects playlist URLs with list=PLAYLIST_ID', () => {
    const res = parseYouTubeUrl('https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf');
    expect(res).toMatchObject({
      ok: true,
      kind: 'playlist',
      playlistId: 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf',
      videoId: null,
    });

    const watchWithList = parseYouTubeUrl(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf'
    );
    expect(watchWithList).toMatchObject({
      ok: true,
      kind: 'playlist',
      playlistId: 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf',
      videoId: 'dQw4w9WgXcQ',
    });
  });

  it('extracts video ID from YouTube /live/ URLs', () => {
    const live1 = parseYouTubeUrl('https://www.youtube.com/live/jfKfPfyJRdk');
    expect(live1).toEqual({
      ok: true,
      kind: 'video',
      videoId: 'jfKfPfyJRdk',
      canonicalUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    });

    const liveNoId = parseYouTubeUrl('https://www.youtube.com/@LofiGirl/live');
    expect(liveNoId.ok).toBe(false);
    expect(liveNoId.error).toMatch(/video id/i);
  });

  it('rejects empty input with a helpful message', () => {
    const res = extractYouTubeVideoId('   ');
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/paste a youtube video link/i);
  });

  it('rejects non-YouTube domains', () => {
    const res = extractYouTubeVideoId('https://vimeo.com/123456789');
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/valid youtube link/i);
  });

  it('rejects playlist-only URLs in extractYouTubeVideoId', () => {
    const res = extractYouTubeVideoId('https://www.youtube.com/playlist?list=PL1234567890');
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/playlist/i);
  });

  it('rejects invalid or incomplete video IDs', () => {
    const res = extractYouTubeVideoId('https://www.youtube.com/watch?v=short');
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/invalid|incomplete/i);
  });

  it('rejects unsafe schemes', () => {
    const res = extractYouTubeVideoId('javascript:alert(1)');
    expect(res.ok).toBe(false);
  });
});

describe('getYouTubeErrorMessage', () => {
  it('returns clear messages for official YouTube error codes', () => {
    expect(getYouTubeErrorMessage(2)).toMatch(/invalid/i);
    expect(getYouTubeErrorMessage(5)).toMatch(/html5/i);
    expect(getYouTubeErrorMessage(100)).toMatch(/unavailable/i);
    expect(getYouTubeErrorMessage(101)).toMatch(/embedding is disabled/i);
    expect(getYouTubeErrorMessage(150)).toMatch(/embedding is disabled/i);
  });
});

describe('formatPlaybackTime and buildYouTubeWatchUrl', () => {
  it('formats seconds into M:SS and H:MM:SS', () => {
    expect(formatPlaybackTime(0)).toBe('0:00');
    expect(formatPlaybackTime(9)).toBe('0:09');
    expect(formatPlaybackTime(75)).toBe('1:15');
    expect(formatPlaybackTime(3661)).toBe('1:01:01');
    expect(formatPlaybackTime(-5)).toBe('0:00');
  });

  it('builds a canonical watch URL', () => {
    expect(buildYouTubeWatchUrl('dQw4w9WgXcQ')).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    );
  });
});

describe('storage validation security', () => {
  it('sanitizes malformed or oversized persisted queue data', () => {
    window.localStorage.setItem(
      'focustube_queue_v2',
      JSON.stringify([
        { videoId: '<script>alert(1)</script>' },
        { videoId: 'dQw4w9WgXcQ' },
        { videoId: 'dQw4w9WgXcQ' },
        { videoId: 'M7lc1UVf-VE' },
        { videoId: 'aqz-KE-bpKQ' },
        { videoId: 'jNQXAC9IVRw' },
        { videoId: '9bZkp7q19f0' },
        { videoId: 'kJQP7kiw5Fk' },
      ])
    );

    const restored = loadQueue();
    expect(restored).toHaveLength(5);
    expect(restored.map((q) => q.videoId)).toEqual([
      'dQw4w9WgXcQ',
      'M7lc1UVf-VE',
      'aqz-KE-bpKQ',
      'jNQXAC9IVRw',
      '9bZkp7q19f0',
    ]);
  });

  it('rejects invalid persisted session IDs', () => {
    window.localStorage.setItem(
      'focustube_session_v2',
      JSON.stringify({ currentVideoId: 'bad<id>', playlist: { playlistId: 'bad playlist!' } })
    );
    expect(loadSessionState()).toEqual({ currentVideoId: null, playlist: null });
  });
});
