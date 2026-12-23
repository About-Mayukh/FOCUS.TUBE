import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

const SAMPLE_IDS = [
  'dQw4w9WgXcQ',
  'M7lc1UVf-VE',
  'aqz-KE-bpKQ',
  'jNQXAC9IVRw',
  '9bZkp7q19f0',
  'kJQP7kiw5Fk',
  'fJ9rUzIMcZQ',
];

function createMockYTSystem({ isLive = false } = {}) {
  const instances = [];

  class MockYTPlayer {
    constructor(element, options) {
      this.element = element;
      this.options = options;
      this.currentVideoId = options.videoId || null;
      this.state = options.playerVars?.autoplay === 1 ? 1 : 5;
      this.currentTime = 42;
      this.duration = isLive ? 0 : 600;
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
      this.loadVideoById = vi.fn((nextId) => {
        this.currentVideoId = nextId;
        this.state = 1;
        this.options.events?.onStateChange?.({ data: 1, target: this });
      });
      this.cueVideoById = vi.fn((nextId) => {
        this.currentVideoId = nextId;
        this.state = 5;
        this.options.events?.onStateChange?.({ data: 5, target: this });
      });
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
        title: `Title for ${this.currentVideoId || 'playlist'}`,
        isLive,
      }));
      this.getPlaylist = vi.fn(() =>
        options.playerVars?.list ? ['vid1', 'vid2', 'vid3'] : null
      );
      this.getPlaylistIndex = vi.fn(() => 0);
      this.destroy = vi.fn();

      instances.push(this);

      queueMicrotask(() => {
        this.options.events?.onReady?.({ target: this });
        if (options.playerVars?.autoplay === 1 && !isLive) {
          this.options.events?.onStateChange?.({ data: 1, target: this });
        }
      });
    }

    triggerEnded() {
      this.state = 0;
      this.options.events?.onStateChange?.({ data: 0, target: this });
    }
  }

  window.YT = { Player: MockYTPlayer };
  return instances;
}

describe('FocusTube V2 Features', () => {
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

  it('supports adding 1 to 5 videos, rejects 6th & duplicates, and auto-advances until complete', async () => {
    const instances = createMockYTSystem();
    render(<App />);

    // Start playing video 0
    const homeInput = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(homeInput, {
      target: { value: `https://youtu.be/${SAMPLE_IDS[0]}` },
    });
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));
    await act(async () => {});

    // Open queue panel
    fireEvent.click(screen.getByRole('button', { name: /toggle next play queue/i }));

    const queueInput = screen.getByPlaceholderText(/paste youtube link to queue/i);
    const addButton = screen.getByRole('button', { name: /add to queue/i });

    // Add 5 queued videos (SAMPLE_IDS[1..5]); currently playing SAMPLE_IDS[0] does NOT count toward 5
    for (let i = 1; i <= 5; i += 1) {
      fireEvent.change(queueInput, {
        target: { value: `https://www.youtube.com/watch?v=${SAMPLE_IDS[i]}` },
      });
      fireEvent.click(addButton);
    }

    expect(screen.getByLabelText('Queue count')).toHaveTextContent('5/5');

    // Attempt to add a 6th video
    fireEvent.change(queueInput, {
      target: { value: `https://www.youtube.com/watch?v=${SAMPLE_IDS[6]}` },
    });
    fireEvent.click(addButton);
    expect(screen.getByRole('alert')).toHaveTextContent(/queue is full \(5\/5\)/i);

    // Remove one video so we can test duplicate detection
    fireEvent.click(
      screen.getByRole('button', { name: `Remove video ${SAMPLE_IDS[5]} from queue` })
    );
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('4/5');

    // Attempt duplicate of currently queued video
    fireEvent.change(queueInput, {
      target: { value: `https://www.youtube.com/watch?v=${SAMPLE_IDS[1]}` },
    });
    fireEvent.click(addButton);
    expect(screen.getByRole('alert')).toHaveTextContent(/already in your next play queue/i);

    // Attempt duplicate of currently playing video
    fireEvent.change(queueInput, {
      target: { value: `https://www.youtube.com/watch?v=${SAMPLE_IDS[0]}` },
    });
    fireEvent.click(addButton);
    expect(screen.getByRole('alert')).toHaveTextContent(/currently playing/i);

    // Finish videos sequentially and verify auto-advance without page reload
    const player = instances[0];
    for (let nextIndex = 1; nextIndex <= 4; nextIndex += 1) {
      act(() => {
        player.triggerEnded();
      });
      expect(player.loadVideoById).toHaveBeenCalledWith(SAMPLE_IDS[nextIndex]);
      expect(screen.getByLabelText('Queue count')).toHaveTextContent(`${4 - nextIndex}/5`);
    }

    // Finish the final video -> shows "Your queue is complete!"
    act(() => {
      player.triggerEnded();
    });
    expect(screen.getAllByText('Your queue is complete!').length).toBeGreaterThanOrEqual(1);
  });

  it('prompts on playlist URLs, supports Yes/No, keeps playlists out of queue, and exits cleanly', async () => {
    const instances = createMockYTSystem();
    render(<App />);

    // Queue one individual video first to ensure playlist mode never mixes with queue
    const homeInput = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(homeInput, {
      target: { value: `https://youtu.be/${SAMPLE_IDS[0]}` },
    });
    fireEvent.click(screen.getByRole('button', { name: /add to queue/i }));
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('1/5');

    // Paste playlist URL and submit
    fireEvent.change(homeInput, {
      target: {
        value: 'https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));

    // Confirmation modal appears
    expect(screen.getByRole('heading', { name: 'Playlist detected!' })).toBeInTheDocument();
    expect(screen.getByText('Do you want to play the entire playlist?')).toBeInTheDocument();

    // Cancel first -> stays on homepage, does not load playlist
    fireEvent.click(screen.getByRole('button', { name: 'No, Cancel' }));
    expect(screen.queryByRole('heading', { name: 'Playlist detected!' })).not.toBeInTheDocument();
    expect(instances).toHaveLength(0);
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('1/5');

    // Submit again and confirm YES
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Play Playlist' }));

    await act(async () => {});

    expect(instances).toHaveLength(1);
    expect(instances[0].options.playerVars).toMatchObject({
      listType: 'playlist',
      list: 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf',
    });

    // Playlist item did not enter individual queue (still 1/5)
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('1/5');
    expect(screen.getByText('Playlist Mode')).toBeInTheDocument();

    // In Playlist Mode, ending a track does NOT shift the individual queue
    act(() => {
      instances[0].triggerEnded();
    });
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('1/5');

    // Exit Playlist triggers confirmation dialog; confirming returns home cleanly while preserving the individual queue
    fireEvent.click(screen.getByRole('button', { name: /exit playlist/i }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Exit Playlist' })
    );
    expect(screen.getByRole('heading', { name: /your video\. your space\./i })).toBeInTheDocument();
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('1/5');
  });

  it('pauses on inactivity timeout, resets on touch activity, and resumes only via button', async () => {
    vi.useFakeTimers();
    const instances = createMockYTSystem();

    render(<App inactivityTimeoutMs={5000} />);

    const homeInput = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(homeInput, {
      target: { value: `https://youtu.be/${SAMPLE_IDS[0]}` },
    });
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));
    await act(async () => {});

    const player = instances[0];

    // Advance 3s, then simulate mobile touch interaction to reset the 5s timer
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    fireEvent.touchStart(window);

    // Advance another 3s (total 6s since start, but only 3s since touch) -> NOT paused yet
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByText('Video paused due to inactivity.')).not.toBeInTheDocument();

    // Advance remaining 2s without interaction -> auto-pause triggers
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(player.pauseVideo).toHaveBeenCalled();
    expect(screen.getByText('Video paused due to inactivity.')).toBeInTheDocument();
    expect(screen.getByText('Are you still watching?')).toBeInTheDocument();

    // Touching/moving does NOT auto-resume without clicking Resume Watching
    fireEvent.touchStart(window);
    expect(screen.getByText('Video paused due to inactivity.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Resume Watching' }));
    expect(screen.queryByText('Video paused due to inactivity.')).not.toBeInTheDocument();
    expect(player.playVideo).toHaveBeenCalledTimes(2);
  });

  it('supports live streams in Cinema & Listener Mode, applies inactivity auto-pause, and only advances queue when final ENDED is confirmed', async () => {
    vi.useFakeTimers();
    const instances = createMockYTSystem({ isLive: true });
    render(<App inactivityTimeoutMs={5000} />);

    // 1. Load a YouTube /live/ URL
    const homeInput = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(homeInput, {
      target: { value: 'https://www.youtube.com/live/jfKfPfyJRdk' },
    });
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));
    await act(async () => {});

    expect(instances).toHaveLength(1);
    const player = instances[0];
    expect(player.options.videoId).toBe('jfKfPfyJRdk');

    // Queue a follow-up video while watching the live stream
    fireEvent.click(screen.getByRole('button', { name: /toggle next play queue/i }));
    fireEvent.change(screen.getByPlaceholderText(/paste youtube link to queue/i), {
      target: { value: `https://youtu.be/${SAMPLE_IDS[0]}` },
    });
    fireEvent.click(screen.getByRole('button', { name: /add to queue/i }));
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('1/5');
    expect(screen.getByText('LIVE')).toBeInTheDocument();

    // Switch to Listener Mode on the live stream
    fireEvent.click(screen.getByRole('button', { name: /listener mode/i }));
    expect(screen.getByText('Listening to your lecture')).toBeInTheDocument();
    expect(screen.getByText('LIVE')).toBeInTheDocument();
    expect(screen.getByLabelText('Playback time')).toHaveTextContent('0:42');

    // Inactivity auto-pause applies to live streams in Listener Mode
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(player.pauseVideo).toHaveBeenCalled();
    expect(screen.getByText('Video paused due to inactivity.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Resume Watching' }));
    expect(screen.queryByText('Video paused due to inactivity.')).not.toBeInTheDocument();

    // If an ENDED callback fires while player state is still PLAYING/BUFFERING (not confirmed final ENDED),
    // do NOT advance the Next Play queue!
    act(() => {
      player.state = 1;
      player.options.events?.onStateChange?.({ data: 0, target: player });
    });
    expect(player.loadVideoById).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /toggle listener mode queue/i })).toHaveTextContent(
      'Queue (1/5)'
    );

    // Once the live stream actually ends and player confirms final state === ENDED (0), advance queue
    act(() => {
      player.triggerEnded();
    });
    expect(player.loadVideoById).toHaveBeenCalledWith(SAMPLE_IDS[0]);
  });

  it('shows offline screen on disconnect, preserves queue & video, and requires Retry after reconnect', async () => {
    const instances = createMockYTSystem();
    render(<App />);

    const homeInput = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(homeInput, {
      target: { value: `https://youtu.be/${SAMPLE_IDS[0]}` },
    });
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));
    await act(async () => {});

    // Add a video to the queue
    fireEvent.click(screen.getByRole('button', { name: /toggle next play queue/i }));
    fireEvent.change(screen.getByPlaceholderText(/paste youtube link to queue/i), {
      target: { value: `https://youtu.be/${SAMPLE_IDS[1]}` },
    });
    fireEvent.click(screen.getByRole('button', { name: /add to queue/i }));
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('1/5');

    // Simulate losing internet connection
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: false,
      });
      window.dispatchEvent(new Event('offline'));
    });

    expect(screen.getByText('😭')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Oops! No Internet!' })).toBeInTheDocument();
    expect(
      screen.getByText("please don't tell me you don't have internet connection")
    ).toBeInTheDocument();
    expect(screen.getByText('Waiting for your connection...')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expect(instances[0].pauseVideo).toHaveBeenCalled();

    // Simulate reconnecting internet -> must NOT auto-restart; Retry button appears
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: true,
      });
      window.dispatchEvent(new Event('online'));
    });

    const retryButton = screen.getByRole('button', { name: 'Retry' });
    expect(retryButton).toBeInTheDocument();

    fireEvent.click(retryButton);
    expect(screen.queryByRole('heading', { name: 'Oops! No Internet!' })).not.toBeInTheDocument();
    // Queue & video ID preserved
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('1/5');
    expect(instances).toHaveLength(1);
  });

  it('restores queue and current video on refresh without auto-restarting playback', async () => {
    const instances = createMockYTSystem();

    window.localStorage.setItem(
      'focustube_session_v2',
      JSON.stringify({ currentVideoId: SAMPLE_IDS[0], playlist: null })
    );
    window.localStorage.setItem(
      'focustube_queue_v2',
      JSON.stringify([{ videoId: SAMPLE_IDS[1] }, { videoId: SAMPLE_IDS[2] }])
    );

    render(<App />);
    await act(async () => {});

    expect(instances).toHaveLength(1);
    // Must NOT automatically start playback after page refresh
    expect(instances[0].options.playerVars.autoplay).toBe(0);
    expect(instances[0].playVideo).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('2/5');
    expect(screen.getByText(/session restored/i)).toBeInTheDocument();
  });

  it('works seamlessly with Listener Mode and Next Play Queue', async () => {
    const instances = createMockYTSystem();
    render(<App />);

    const homeInput = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(homeInput, {
      target: { value: `https://youtu.be/${SAMPLE_IDS[0]}` },
    });
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));
    await act(async () => {});

    // Enter Listener Mode
    fireEvent.click(screen.getByRole('button', { name: /listener mode/i }));
    expect(screen.getByText('Listening to your lecture')).toBeInTheDocument();

    // Open queue inside Listener Mode and add a video
    fireEvent.click(screen.getByRole('button', { name: /toggle listener mode queue/i }));
    fireEvent.change(screen.getByPlaceholderText(/paste youtube link to queue/i), {
      target: { value: `https://youtu.be/${SAMPLE_IDS[1]}` },
    });
    fireEvent.click(screen.getByRole('button', { name: /add to queue/i }));
    expect(screen.getByLabelText('Queue count')).toHaveTextContent('1/5');

    // Video ends while still in Listener Mode -> advances to next video without leaving Listener Mode
    act(() => {
      instances[0].triggerEnded();
    });
    expect(instances[0].loadVideoById).toHaveBeenCalledWith(SAMPLE_IDS[1]);
    expect(screen.getByText('Listening to your lecture')).toBeInTheDocument();

    // Final queued video ends -> shows "Your queue is complete!" inside Listener Mode queue
    act(() => {
      instances[0].triggerEnded();
    });
    expect(screen.getByText('Your queue is complete!')).toBeInTheDocument();
  });
});
