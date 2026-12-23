import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { loadPlaybackState, savePlaybackState } from '../utils/storage';

const PLAYLIST_ID = 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf';
const PLAYLIST_VIDEOS = [
  'dQw4w9WgXcQ',
  'M7lc1UVf-VE',
  'aqz-KE-bpKQ',
  'jNQXAC9IVRw',
  '9bZkp7q19f0',
];

function createPlaylistMockYT({
  playlistIds = PLAYLIST_VIDEOS,
  titlesById = {
    dQw4w9WgXcQ: 'First Track',
    'M7lc1UVf-VE': 'Second Track',
    'aqz-KE-bpKQ': 'Third Track',
    jNQXAC9IVRw: 'Fourth Track',
    '9bZkp7q19f0': 'Fifth Track',
  },
  durationsById = {
    dQw4w9WgXcQ: 212,
    'M7lc1UVf-VE': 340,
    'aqz-KE-bpKQ': 485,
    jNQXAC9IVRw: 19,
    '9bZkp7q19f0': 253,
  },
  dropFirstLoadToZeroOnReload = false,
} = {}) {
  const instances = [];

  class MockPlaylistYTPlayer {
    constructor(element, options) {
      this.element = element;
      this.options = options;
      this.playlist = [...playlistIds];

      // Real YouTube embed playerVars.index behaves 1-based for listType=playlist (omitted/0/1 => index 0, N => index N-1)
      const rawParamIdx =
        typeof options.playerVars?.index === 'number' ? options.playerVars.index : 0;
      const startIdx = rawParamIdx > 1 ? rawParamIdx - 1 : 0;
      // Simulate real-world bug hazard where player might start at 0 if not explicitly restored
      this.playlistIndex = dropFirstLoadToZeroOnReload ? 0 : startIdx;
      this.currentVideoId = this.playlist[this.playlistIndex] || null;
      this.currentTime =
        typeof options.playerVars?.start === 'number' && !dropFirstLoadToZeroOnReload
          ? options.playerVars.start
          : 0;
      this.state = options.playerVars?.autoplay === 1 ? 1 : 5;
      this.volume = 100;
      this.muted = false;
      this.playbackRate = 1;

      this.playVideo = vi.fn(() => {
        this.state = 1;
        this.options.events?.onStateChange?.({ data: 1, target: this });
      });
      this.pauseVideo = vi.fn(() => {
        this.state = 2;
        this.options.events?.onStateChange?.({ data: 2, target: this });
      });
      this.seekTo = vi.fn((sec) => {
        this.currentTime = sec;
      });
      this.playVideoAt = vi.fn((idx) => {
        this.playlistIndex = idx;
        this.currentVideoId = this.playlist[idx] || null;
        this.currentTime = 0;
        this.state = 1;
        this.options.events?.onStateChange?.({ data: 1, target: this });
      });
      this.loadPlaylist = vi.fn((arg) => {
        const idx = typeof arg === 'object' && typeof arg.index === 'number' ? arg.index : 0;
        const start =
          typeof arg === 'object' && typeof arg.startSeconds === 'number' ? arg.startSeconds : 0;
        this.playlistIndex = idx;
        this.currentVideoId = this.playlist[idx] || null;
        this.currentTime = start;
        this.state = 1;
        this.options.events?.onStateChange?.({ data: 1, target: this });
      });
      this.cuePlaylist = vi.fn((arg) => {
        const idx = typeof arg === 'object' && typeof arg.index === 'number' ? arg.index : 0;
        const start =
          typeof arg === 'object' && typeof arg.startSeconds === 'number' ? arg.startSeconds : 0;
        this.playlistIndex = idx;
        this.currentVideoId = this.playlist[idx] || null;
        this.currentTime = start;
        this.state = 5;
        this.options.events?.onStateChange?.({ data: 5, target: this });
      });
      this.getPlayerState = vi.fn(() => this.state);
      this.getCurrentTime = vi.fn(() => this.currentTime);
      this.getDuration = vi.fn(() => durationsById[this.currentVideoId] || 0);
      this.getVolume = vi.fn(() => this.volume);
      this.setVolume = vi.fn((v) => {
        this.volume = v;
      });
      this.isMuted = vi.fn(() => this.muted);
      this.mute = vi.fn(() => {
        this.muted = true;
      });
      this.unMute = vi.fn(() => {
        this.muted = false;
      });
      this.getPlaybackRate = vi.fn(() => this.playbackRate);
      this.setPlaybackRate = vi.fn((r) => {
        this.playbackRate = r;
      });
      this.getAvailablePlaybackRates = vi.fn(() => [0.5, 1, 1.25, 1.5, 2]);
      this.getPlaylist = vi.fn(() => this.playlist);
      this.getPlaylistIndex = vi.fn(() => this.playlistIndex);
      this.getVideoData = vi.fn(() => ({
        video_id: this.currentVideoId,
        title: titlesById[this.currentVideoId] || '',
        isLive: false,
      }));
      this.destroy = vi.fn();

      instances.push(this);

      queueMicrotask(() => {
        this.options.events?.onReady?.({ target: this });
        if (options.playerVars?.autoplay === 1) {
          this.options.events?.onStateChange?.({ data: 1, target: this });
        } else {
          this.options.events?.onStateChange?.({ data: 5, target: this });
        }
      });
    }

    triggerNetworkError(code = 5) {
      this.options.events?.onError?.({ data: code });
    }
  }

  window.YT = { Player: MockPlaylistYTPlayer };
  return instances;
}

async function startPlaylistInApp() {
  const input = screen.getByPlaceholderText(/paste your youtube video link here/i);
  fireEvent.change(input, {
    target: { value: `https://www.youtube.com/playlist?list=${PLAYLIST_ID}` },
  });
  fireEvent.click(screen.getByRole('button', { name: /play video/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Yes, Play Playlist' }));
  await act(async () => {});
}

describe('FocusTube Playlist Display & Restoration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('displays all playlist videos with thumbnails, order, fallback titles, and highlights selected video', async () => {
    const instances = createPlaylistMockYT({
      // Only 1st video has an API-provided title initially; others must use safe fallbacks
      titlesById: {
        dQw4w9WgXcQ: 'First Official Title',
      },
    });
    render(<App />);
    await startPlaylistInApp();

    const playlistAside = screen.getByRole('complementary', { name: 'Playlist Videos' });
    expect(playlistAside).toBeInTheDocument();

    // Position badge shows 1/5
    expect(within(playlistAside).getByLabelText('Playlist position')).toHaveTextContent('1/5');

    // All 5 videos rendered with thumbnails and order numbers
    const buttons = within(playlistAside).getAllByRole('button').filter((b) =>
      b.getAttribute('aria-expanded') === null
    );
    expect(buttons).toHaveLength(5);
    expect(within(playlistAside).getByText('First Official Title')).toBeInTheDocument();
    expect(within(playlistAside).getByText('Playlist Video 3')).toBeInTheDocument();
    expect(buttons[0]).toHaveAttribute('aria-current', 'true');

    // Click the 3rd video -> calls playVideoAt(2) and highlights 3rd video
    fireEvent.click(buttons[2]);
    expect(instances[0].playVideoAt).toHaveBeenCalledWith(2);
    expect(within(playlistAside).getByLabelText('Playlist position')).toHaveTextContent('3/5');
    expect(buttons[2]).toHaveAttribute('aria-current', 'true');
  });

  it('preserves exact playlist index, timestamp, speed, volume & mute across offline disconnect & Restore (playing & paused)', async () => {
    const instances = createPlaylistMockYT({ dropFirstLoadToZeroOnReload: true });
    render(<App />);
    await startPlaylistInApp();

    const player = instances[0];

    // Select 3rd video (index 2: aqz-KE-bpKQ) and simulate progress to 125.5s with custom speed/volume
    const playlistAside = screen.getByRole('complementary', { name: 'Playlist Videos' });
    const items = within(playlistAside)
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-expanded') === null);
    fireEvent.click(items[2]);

    act(() => {
      player.currentTime = 125.5;
      player.playbackRate = 1.5;
      player.volume = 65;
      player.muted = false;
    });

    // Disconnect internet while 3rd video is playing
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: false,
      });
      window.dispatchEvent(new Event('offline'));
    });

    expect(
      screen.getByText("please don't tell me you don't have internet connection")
    ).toBeInTheDocument();

    // Simulate network error on iframe while offline AND player resetting to 0 on reload
    act(() => {
      player.playlistIndex = 0;
      player.currentVideoId = PLAYLIST_VIDEOS[0];
      player.currentTime = 0;
      player.triggerNetworkError(5);
    });

    // Saved snapshot in localStorage must NOT be overwritten by error or index 0!
    const saved = loadPlaybackState();
    expect(saved).toMatchObject({
      mode: 'playlist',
      playlistId: PLAYLIST_ID,
      currentVideoId: 'aqz-KE-bpKQ',
      currentPlaylistIndex: 2,
      currentTime: 125.5,
      wasPlaying: true,
      playbackRate: 1.5,
      volume: 65,
      isMuted: false,
    });

    // Reconnect internet -> must NOT auto-start
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: true,
      });
      window.dispatchEvent(new Event('online'));
    });

    // Press Retry (Restore)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await act(async () => {});

    // Even after reload where player initially dropped to index 0, restoration lock selects exact 0-based index 2 & seeks!
    const restoredPlayer = instances[instances.length - 1];
    expect(restoredPlayer.playVideoAt).toHaveBeenCalledWith(2);
    expect(restoredPlayer.seekTo).toHaveBeenCalledWith(125.5, true);
    expect(restoredPlayer.getCurrentTime()).toBe(125.5);
    expect(restoredPlayer.setPlaybackRate).toHaveBeenCalledWith(1.5);
    expect(restoredPlayer.setVolume).toHaveBeenCalledWith(65);
    expect(restoredPlayer.unMute).toHaveBeenCalled();
    expect(restoredPlayer.getPlayerState()).toBe(1);
    expect(screen.getByLabelText('Playlist position')).toHaveTextContent('3/5');

    // --- Now test PAUSED restoration on the LAST video (index 4) ---
    const refreshedAside = screen.getByRole('complementary', { name: 'Playlist Videos' });
    const refreshedItems = within(refreshedAside)
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-expanded') === null);
    fireEvent.click(refreshedItems[4]);

    act(() => {
      restoredPlayer.currentTime = 88;
      restoredPlayer.pauseVideo();
    });

    // Disconnect while paused on last video
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: false,
      });
      window.dispatchEvent(new Event('offline'));
    });

    // Reconnect and click Retry
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: true,
      });
      window.dispatchEvent(new Event('online'));
    });

    restoredPlayer.playVideo.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await act(async () => {});

    // Must remain paused (wasPlaying was false) and stay on last video (5/5) without creating a duplicate player
    expect(instances).toHaveLength(2);
    expect(restoredPlayer.playVideo).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Playlist position')).toHaveTextContent('5/5');
  });

  it('shows Continue where you left off? on refresh and supports Resume, Start from Beginning, and Dismiss', async () => {
    const instances = createPlaylistMockYT();

    savePlaybackState({
      mode: 'playlist',
      playlistId: PLAYLIST_ID,
      currentVideoId: 'aqz-KE-bpKQ',
      currentPlaylistIndex: 2,
      currentTime: 140,
      wasPlaying: true,
      playbackRate: 1.25,
      volume: 80,
      isMuted: true,
    });

    const { unmount } = render(<App />);

    // Must show recovery prompt and NOT auto-start playback on load
    expect(screen.getByRole('heading', { name: 'Continue where you left off?' })).toBeInTheDocument();
    expect(instances).toHaveLength(0);

    // 1. Test Dismiss: stays on Home Screen and preserves saved state in localStorage
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(
      screen.queryByRole('heading', { name: 'Continue where you left off?' })
    ).not.toBeInTheDocument();
    expect(loadPlaybackState()).toMatchObject({
      mode: 'playlist',
      playlistId: PLAYLIST_ID,
      currentPlaylistIndex: 2,
      currentTime: 140,
    });
    unmount();

    // 2. Reopen and test Resume
    const resumeInstances = createPlaylistMockYT();
    const { unmount: unmountResume } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    await act(async () => {});

    expect(resumeInstances).toHaveLength(1);
    expect(resumeInstances[0].options.playerVars).toMatchObject({
      listType: 'playlist',
      list: PLAYLIST_ID,
      index: 3,
      start: 140,
    });
    expect(resumeInstances[0].setPlaybackRate).toHaveBeenCalledWith(1.25);
    expect(resumeInstances[0].setVolume).toHaveBeenCalledWith(80);
    expect(resumeInstances[0].mute).toHaveBeenCalled();
    expect(screen.getByLabelText('Playlist position')).toHaveTextContent('3/5');
    unmountResume();

    // 3. Reopen and test Start from Beginning
    savePlaybackState({
      mode: 'playlist',
      playlistId: PLAYLIST_ID,
      currentVideoId: 'aqz-KE-bpKQ',
      currentPlaylistIndex: 2,
      currentTime: 140,
      wasPlaying: true,
    });
    const beginInstances = createPlaylistMockYT();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Start from Beginning' }));
    await act(async () => {});

    expect(beginInstances).toHaveLength(1);
    expect(beginInstances[0].options.playerVars).toMatchObject({
      listType: 'playlist',
      list: PLAYLIST_ID,
    });
    expect(beginInstances[0].options.playerVars.index).toBeUndefined();
    expect(screen.getByLabelText('Playlist position')).toHaveTextContent('1/5');
  });

  it('shows a clear error instead of falling back to index 0 when the saved video was removed from the playlist', async () => {
    // Playlist no longer contains 'deletedVid1'
    createPlaylistMockYT({
      playlistIds: ['dQw4w9WgXcQ', 'M7lc1UVf-VE'],
    });

    savePlaybackState({
      mode: 'playlist',
      playlistId: PLAYLIST_ID,
      currentVideoId: 'deletedVid1',
      currentPlaylistIndex: 3,
      currentTime: 95,
      wasPlaying: true,
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    await act(async () => {});

    expect(screen.getByRole('alert')).toHaveTextContent(/could not be located in this playlist/i);
  });

  it('saves playback state periodically every 2s while playing and keeps Playlist Panel synced in Listener Mode', async () => {
    vi.useFakeTimers();
    const instances = createPlaylistMockYT();
    render(<App />);

    const input = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(input, {
      target: { value: `https://www.youtube.com/playlist?list=${PLAYLIST_ID}` },
    });
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Play Playlist' }));
    await act(async () => {});

    const player = instances[0];
    act(() => {
      player.playlistIndex = 1;
      player.currentVideoId = PLAYLIST_VIDEOS[1];
      player.currentTime = 77.5;
    });

    // Advance 2 seconds -> periodic autosave persists index 1 and 77.5s
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(loadPlaybackState()).toMatchObject({
      mode: 'playlist',
      currentVideoId: PLAYLIST_VIDEOS[1],
      currentPlaylistIndex: 1,
      currentTime: 77.5,
      wasPlaying: true,
    });

    // Switch to Listener Mode and open Playlist drawer inside Listener Mode
    fireEvent.click(screen.getByRole('button', { name: /listener mode/i }));
    fireEvent.click(screen.getByRole('button', { name: /toggle listener mode playlist/i }));

    expect(screen.getByRole('complementary', { name: 'Playlist Videos' })).toBeInTheDocument();
    expect(screen.getByLabelText('Playlist position')).toHaveTextContent('2/5');
  });
});
