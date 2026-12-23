import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

function setupMockYouTubeAPI() {
  const playerInstances = [];

  class MockYTPlayer {
    constructor(element, options) {
      this.element = element;
      this.options = options;
      this.state = 1; // PLAYING
      this.currentTime = 124;
      this.duration = 900;
      this.volume = 80;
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
      this.getPlayerState = vi.fn(() => this.state);
      this.getCurrentTime = vi.fn(() => this.currentTime);
      this.getDuration = vi.fn(() => this.duration);
      this.getVolume = vi.fn(() => this.volume);
      this.setVolume = vi.fn((vol) => {
        this.volume = vol;
      });
      this.isMuted = vi.fn(() => this.muted);
      this.mute = vi.fn(() => {
        this.muted = true;
      });
      this.unMute = vi.fn(() => {
        this.muted = false;
      });
      this.getPlaybackRate = vi.fn(() => this.playbackRate);
      this.setPlaybackRate = vi.fn((rate) => {
        this.playbackRate = rate;
      });
      this.getAvailablePlaybackRates = vi.fn(() => [0.5, 0.75, 1, 1.25, 1.5, 2]);
      this.destroy = vi.fn();

      playerInstances.push(this);

      queueMicrotask(() => {
        this.options.events?.onReady?.({ target: this });
        this.options.events?.onStateChange?.({ data: 1, target: this });
      });
    }
  }

  window.YT = { Player: MockYTPlayer };
  return playerInstances;
}

describe('Listener Mode', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('switches cleanly to Listener Mode without pausing or reloading the YouTube player', async () => {
    const instances = setupMockYouTubeAPI();

    render(<App />);

    const input = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(input, {
      target: { value: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));

    await act(async () => {});

    expect(instances).toHaveLength(1);
    const player = instances[0];
    expect(player.options.playerVars).toMatchObject({
      autoplay: 1,
      playsinline: 1,
      controls: 1,
      rel: 0,
      modestbranding: 1,
    });

    // Enter Listener Mode
    fireEvent.click(screen.getByRole('button', { name: /listener mode/i }));

    expect(screen.getByRole('region', { name: /listener mode/i })).toHaveClass('bg-black');
    expect(screen.getByText('Listening to your lecture')).toBeInTheDocument();
    expect(screen.getByText('Audio playing')).toBeInTheDocument();
    expect(screen.getByLabelText('Playback time')).toHaveTextContent(/2:04\s*\/\s*15:00/);

    // Must NOT destroy or pause video when entering Listener Mode
    expect(player.destroy).not.toHaveBeenCalled();
    expect(player.pauseVideo).not.toHaveBeenCalled();
    expect(instances).toHaveLength(1);

    // Controls inside Listener Mode call YouTube API
    fireEvent.click(screen.getByRole('button', { name: /pause audio/i }));
    expect(player.pauseVideo).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Paused')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Playback speed'), { target: { value: '1.5' } });
    expect(player.setPlaybackRate).toHaveBeenCalledWith(1.5);

    fireEvent.change(screen.getByLabelText('Volume'), { target: { value: '45' } });
    expect(player.setVolume).toHaveBeenCalledWith(45);

    // Exit Listener Mode with Escape
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: /listener mode/i })).not.toBeInTheDocument();
    expect(player.destroy).not.toHaveBeenCalled();
    expect(instances).toHaveLength(1);

    // Re-enter via L shortcut
    fireEvent.keyDown(window, { key: 'l' });
    expect(screen.getByRole('region', { name: /listener mode/i })).toBeInTheDocument();
  });
});
