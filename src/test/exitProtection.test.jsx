import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { CinemaPlayer } from '../components/CinemaPlayer';
import { loadPlaybackState } from '../utils/storage';

const PLAYLIST_ID = 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf';
const TRACK_IDS = [
  'dQw4w9WgXcQ',
  'M7lc1UVf-VE',
  'aqz-KE-bpKQ',
  'jNQXAC9IVRw',
];

function installMockYT({ initialPaused = false } = {}) {
  const instances = [];

  class MockExitTestYTPlayer {
    constructor(element, options) {
      this.element = element;
      this.options = options;
      this.playlist = options.playerVars?.list ? [...TRACK_IDS] : null;
      const rawParamIdx =
        typeof options.playerVars?.index === 'number' ? options.playerVars.index : 0;
      this.playlistIndex = this.playlist ? (rawParamIdx > 1 ? rawParamIdx - 1 : 0) : 0;
      this.currentVideoId = this.playlist
        ? this.playlist[this.playlistIndex]
        : options.videoId || null;
      this.state = initialPaused ? 2 : options.playerVars?.autoplay === 1 ? 1 : 5;
      this.currentTime = typeof options.playerVars?.start === 'number' ? options.playerVars.start : 35;
      this.duration = 400;
      this.volume = 85;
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
      this.playVideoAt = vi.fn((idx) => {
        this.playlistIndex = idx;
        this.currentVideoId = this.playlist?.[idx] || null;
        this.currentTime = 0;
        this.state = 1;
        this.options.events?.onStateChange?.({ data: 1, target: this });
      });
      this.loadVideoById = vi.fn((nextId) => {
        this.currentVideoId = nextId;
        this.state = 1;
        this.options.events?.onStateChange?.({ data: 1, target: this });
      });
      this.cueVideoById = vi.fn();
      this.getPlayerState = vi.fn(() => this.state);
      this.getCurrentTime = vi.fn(() => this.currentTime);
      this.getDuration = vi.fn(() => this.duration);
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
      this.getAvailablePlaybackRates = vi.fn(() => [0.5, 1, 1.5, 2]);
      this.getVideoData = vi.fn(() => ({
        video_id: this.currentVideoId,
        title: `Title for ${this.currentVideoId}`,
        isLive: false,
      }));
      this.getPlaylist = vi.fn(() => (this.playlist ? [...this.playlist] : null));
      this.getPlaylistIndex = vi.fn(() => (this.playlist ? this.playlistIndex : -1));
      this.destroy = vi.fn();

      instances.push(this);

      queueMicrotask(() => {
        this.options.events?.onReady?.({ target: this });
        this.options.events?.onStateChange?.({ data: this.state, target: this });
      });
    }
  }

  window.YT = { Player: MockExitTestYTPlayer };
  return instances;
}

async function launchPlaylistInApp(instances) {
  render(<App />);
  const input = screen.getByPlaceholderText(/paste your youtube video link here/i);
  fireEvent.change(input, {
    target: { value: `https://www.youtube.com/playlist?list=${PLAYLIST_ID}` },
  });
  fireEvent.click(screen.getByRole('button', { name: /play video/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Yes, Play Playlist' }));
  await act(async () => {});
  return instances[0];
}

describe('FocusTube Accidental Exit Protection', () => {
  beforeEach(() => {
    window.localStorage.clear();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('protects Exit Playlist against accidental taps via Keep Watching, backdrop click, and Escape without stopping playback', async () => {
    const instances = installMockYT();
    const player = await launchPlaylistInApp(instances);

    // Select Track 3 and advance playback position
    const aside = screen.getByRole('complementary', { name: 'Playlist Videos' });
    const trackButtons = within(aside)
      .getAllByRole('button')
      .filter((btn) => btn.getAttribute('aria-expanded') === null);
    fireEvent.click(trackButtons[2]);
    player.currentTime = 94.5;

    // Clicking Exit Playlist opens dialog; playback is NOT stopped or reset
    fireEvent.click(screen.getByRole('button', { name: 'Exit Playlist' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Exit Playlist?');
    expect(dialog).toHaveTextContent(
      'Are you sure you want to leave this playlist? Your current playback position will be saved so you can continue later.'
    );
    expect(player.pauseVideo).not.toHaveBeenCalled();
    expect(player.destroy).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Playlist position')).toHaveTextContent('3/4');

    // Only one dialog is open at a time (tapping Home behind backdrop shouldn't open a second dialog)
    expect(screen.getAllByRole('dialog')).toHaveLength(1);

    // Cancel via "Keep Watching"
    fireEvent.click(screen.getByRole('button', { name: 'Keep Watching' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Playlist position')).toHaveTextContent('3/4');
    expect(player.destroy).not.toHaveBeenCalled();

    // Open again and cancel by clicking outside backdrop
    fireEvent.click(screen.getByRole('button', { name: 'Exit Playlist' }));
    const backdrop = screen.getByRole('dialog').parentElement;
    fireEvent.click(backdrop);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Playlist position')).toHaveTextContent('3/4');

    // Open again and cancel with Escape
    fireEvent.click(screen.getByRole('button', { name: 'Exit Playlist' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(player.destroy).not.toHaveBeenCalled();
  });

  it('saves playlist state and position on confirmed Exit Playlist and preserves it for future restoration', async () => {
    const instances = installMockYT();
    const { unmount } = render(<App />);

    // Queue an individual video first so we verify queue preservation too
    const input = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(input, { target: { value: `https://youtu.be/${TRACK_IDS[3]}` } });
    fireEvent.click(screen.getByRole('button', { name: /add to queue/i }));

    // Launch playlist and switch to Track 2 at 112.4s
    fireEvent.change(input, {
      target: { value: `https://www.youtube.com/playlist?list=${PLAYLIST_ID}` },
    });
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Play Playlist' }));
    await act(async () => {});

    const player = instances[0];
    const aside = screen.getByRole('complementary', { name: 'Playlist Videos' });
    const trackButtons = within(aside)
      .getAllByRole('button')
      .filter((btn) => btn.getAttribute('aria-expanded') === null);
    fireEvent.click(trackButtons[1]);
    player.currentTime = 112.4;

    fireEvent.click(screen.getByRole('button', { name: 'Exit Playlist' }));
    const confirmBtn = within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Exit Playlist',
    });

    // Double-click confirm button -> triggers exit cleanly once
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);

    expect(screen.getByRole('heading', { name: /your video\. your space\./i })).toBeInTheDocument();
    expect(player.destroy).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('1/5');

    const saved = loadPlaybackState();
    expect(saved).toMatchObject({
      mode: 'playlist',
      playlistId: PLAYLIST_ID,
      currentVideoId: TRACK_IDS[1],
      currentPlaylistIndex: 1,
      currentTime: 112.4,
    });

    // Reopening FocusTube offers exact session recovery
    unmount();
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Continue where you left off?' })).toBeInTheDocument();
    expect(screen.getByText('Video 2')).toBeInTheDocument();
  });

  it('protects Home button during playing playlist & paused video, preserving queue and saved progress on confirm', async () => {
    const instances = installMockYT({ initialPaused: true });
    const player = await launchPlaylistInApp(instances);
    player.currentTime = 77.2;

    // Even when paused, clicking Home asks for confirmation
    fireEvent.click(screen.getByRole('button', { name: /back to home/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Go back to Home?');
    expect(dialog).toHaveTextContent(
      'Your video is still playing. Do you want to leave the player and return to Home? Your progress will be saved.'
    );

    // Stay Here keeps user in player
    fireEvent.click(screen.getByRole('button', { name: 'Stay Here' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(player.destroy).not.toHaveBeenCalled();

    // Switching videos inside Playlist or Change Video must NEVER open exit dialogs
    const aside = screen.getByRole('complementary', { name: 'Playlist Videos' });
    const trackButtons = within(aside)
      .getAllByRole('button')
      .filter((btn) => btn.getAttribute('aria-expanded') === null);
    fireEvent.click(trackButtons[2]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    player.currentTime = 145;
    fireEvent.click(screen.getByRole('button', { name: /back to home/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to Home' }));

    expect(screen.getByRole('heading', { name: /your video\. your space\./i })).toBeInTheDocument();
    expect(player.destroy).toHaveBeenCalledTimes(1);

    const saved = loadPlaybackState();
    expect(saved).toMatchObject({
      mode: 'playlist',
      playlistId: PLAYLIST_ID,
      currentVideoId: TRACK_IDS[2],
      currentPlaylistIndex: 2,
      currentTime: 145,
    });
  });

  it('works inside Listener Mode and ensures Escape only cancels the dialog without leaving Listener Mode', async () => {
    const instances = installMockYT();
    const player = await launchPlaylistInApp(instances);
    player.currentTime = 63;

    // Enter Listener Mode
    fireEvent.click(screen.getByRole('button', { name: /listener mode/i }));
    expect(screen.getByRole('region', { name: /listener mode/i })).toBeInTheDocument();

    // Clicking Home inside Listener Mode opens confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: /back to home/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Go back to Home?');

    // Pressing Escape cancels the dialog WITHOUT leaving Listener Mode
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('region', { name: /listener mode/i })).toBeInTheDocument();
    expect(player.destroy).not.toHaveBeenCalled();

    // Clicking Exit Playlist inside Listener Mode and confirming exits cleanly with state saved
    fireEvent.click(screen.getByRole('button', { name: 'Exit Playlist' }));
    const confirmBtn = within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Exit Playlist',
    });
    fireEvent.click(confirmBtn);

    expect(screen.getByRole('heading', { name: /your video\. your space\./i })).toBeInTheDocument();
    expect(loadPlaybackState()).toMatchObject({
      mode: 'playlist',
      playlistId: PLAYLIST_ID,
      currentTime: 63,
    });
  });

  it('navigates Home directly without confirmation if no active video or playlist is present', () => {
    const onBackHome = vi.fn();
    render(
      <CinemaPlayer
        videoId={null}
        playlistMode={null}
        onToggleListenerMode={vi.fn()}
        onExitListenerMode={vi.fn()}
        onChangeVideo={vi.fn()}
        onExitPlaylist={vi.fn()}
        onBackHome={onBackHome}
        onOpenSettings={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /back to home/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onBackHome).toHaveBeenCalledTimes(1);
  });
});
