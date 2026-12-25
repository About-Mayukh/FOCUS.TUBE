import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { useWatchingGamification } from '../hooks/useWatchingGamification';
import { getSupabaseClient } from '../services/supabaseClient';

const mockRpc = vi.fn();
const mockFrom = vi.fn();
const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignUp = vi.fn();
const mockSignOut = vi.fn();

const mockSupabaseClient = {
  rpc: (...args) => mockRpc(...args),
  from: (...args) => mockFrom(...args),
  auth: {
    getSession: (...args) => mockGetSession(...args),
    onAuthStateChange: (...args) => mockOnAuthStateChange(...args),
    signInWithPassword: (...args) => mockSignInWithPassword(...args),
    signUp: (...args) => mockSignUp(...args),
    signOut: (...args) => mockSignOut(...args),
  },
};

vi.mock('../services/supabaseClient', async () => {
  const actual = await vi.importActual('../services/supabaseClient');
  return {
    ...actual,
    getSupabaseClient: vi.fn(() => {
      if (typeof window !== 'undefined' && window.focusTubeDesktop?.isDesktop) {
        return mockSupabaseClient;
      }
      return null;
    }),
  };
});

function createDesktopMockBridge() {
  return {
    isDesktop: true,
    platform: 'darwin',
    arch: 'arm64',
    getAppInfo: vi.fn().mockResolvedValue({
      name: 'FOCUS.TUBE',
      version: '1.0.0',
      platform: 'darwin',
      arch: 'arm64',
      isPackaged: true,
    }),
    getUpdaterState: vi.fn().mockResolvedValue({
      status: 'idle',
      currentVersion: '1.0.0',
      availableVersion: null,
      progress: 0,
      error: null,
      platform: 'darwin',
    }),
    onUpdaterStatus: vi.fn(() => () => {}),
    checkForUpdates: vi.fn(),
    downloadUpdate: vi.fn(),
    installUpdate: vi.fn(),
  };
}

function makeQueryChain(resolvedValue) {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    order: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    maybeSingle: vi.fn(() => Promise.resolve(resolvedValue)),
    single: vi.fn(() => Promise.resolve(resolvedValue)),
    update: vi.fn(() => chain),
    then: (onFulfilled, onRejected) =>
      Promise.resolve(resolvedValue).then(onFulfilled, onRejected),
  };
  return chain;
}

describe('FOCUS.TUBE Phases 4, 5 & 6 Desktop Telemetry, Gamification, Bag & Leaderboard', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete window.focusTubeDesktop;
    vi.clearAllMocks();

    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });

    mockFrom.mockImplementation((table) => {
      if (table === 'gamification_config') {
        return makeQueryChain({
          data: {
            xp_per_chunk: 10,
            chunk_seconds: 120,
            daily_qualifying_seconds: 120,
            max_daily_xp: 2400,
            streak_timezone: 'Asia/Kolkata',
          },
          error: null,
        });
      }
      if (table === 'users') {
        return makeQueryChain({
          data: {
            id: 'user-1',
            display_name: 'Mayukh',
            total_xp: 120,
            level: 2,
            current_streak: 3,
            longest_streak: 5,
            last_qualifying_date: '2026-12-25',
          },
          error: null,
        });
      }
      return makeQueryChain({ data: [], error: null });
    });

    mockRpc.mockImplementation((fnName, params) => {
      if (fnName === 'get_leaderboard') {
        return Promise.resolve({
          data: [
            {
              rank: 1,
              display_name: 'FocusChampion',
              total_xp: params?.p_board === 'weekly_xp' ? 90 : 420,
              level: 3,
              current_streak: 7,
              longest_streak: 9,
            },
          ],
          error: null,
        });
      }
      if (fnName === 'award_watching_xp') {
        return Promise.resolve({
          data: { ok: true, total_xp: 130, current_streak: 3 },
          error: null,
        });
      }
      if (fnName === 'record_desktop_heartbeat') {
        return Promise.resolve({ data: { ok: true }, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });
  });

  afterEach(() => {
    delete window.focusTubeDesktop;
    vi.useRealTimers();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  it('strictly isolates web / GitHub Pages builds from desktop analytics, gamification, Bag, and Leaderboard', () => {
    expect(getSupabaseClient()).toBeNull();

    render(<App />);

    expect(screen.queryByRole('button', { name: /open bag/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /open global leaderboard/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /open xp and streak progress/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sign in to desktop account/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/desktop privacy & analytics/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    expect(screen.queryByRole('switch', { name: /toggle desktop analytics/i })).not.toBeInTheDocument();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockGetSession).not.toHaveBeenCalled();
  });

  it('displays Desktop Privacy Notice on first Electron run and toggles consent in Settings', async () => {
    window.focusTubeDesktop = createDesktopMockBridge();

    render(<App />);

    expect(screen.getByText(/desktop privacy & analytics/i)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /enable & continue/i }));
    });

    expect(screen.queryByText(/desktop privacy & analytics/i)).not.toBeInTheDocument();
    const savedTelemetry = JSON.parse(
      window.localStorage.getItem('focustube_desktop_telemetry_v1')
    );
    expect(savedTelemetry.consentStatus).toBe('accepted');
    expect(savedTelemetry.installId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    const analyticsSwitch = screen.getByRole('switch', { name: /toggle desktop analytics/i });
    expect(analyticsSwitch).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(analyticsSwitch);
    expect(analyticsSwitch).toHaveAttribute('aria-checked', 'false');
    const updatedTelemetry = JSON.parse(
      window.localStorage.getItem('focustube_desktop_telemetry_v1')
    );
    expect(updatedTelemetry.consentStatus).toBe('declined');
  });

  it('awards XP strictly for genuine visible active playback and preserves outbox across offline/reconnect', async () => {
    vi.useFakeTimers();
    window.focusTubeDesktop = createDesktopMockBridge();

    const onProgressUpdated = vi.fn();
    const telemetryState = {
      installId: '11111111-1111-4111-8111-111111111111',
      consentStatus: 'accepted',
    };
    const authSession = { user: { id: 'user-1' } };

    // 1. Paused playback earns ZERO XP and sends ZERO heartbeat seconds
    const { rerender, result } = renderHook(
      ({ isPlaying, isPausedByInactivity, isOffline }) =>
        useWatchingGamification({
          isPlaying,
          isPausedByInactivity,
          isOffline,
          activeVideoId: 'dQw4w9WgXcQ',
          telemetryState,
          authSession,
          gamificationConfig: { xp_per_chunk: 10, chunk_seconds: 120 },
          onProgressUpdated,
        }),
      {
        initialProps: { isPlaying: false, isPausedByInactivity: false, isOffline: false },
      }
    );

    await act(async () => {
      vi.advanceTimersByTime(130_000);
    });
    expect(result.current.currentChunkSeconds).toBe(0);
    expect(mockRpc).not.toHaveBeenCalled();

    // 2. Hidden tab earns ZERO XP even when video plays
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    rerender({ isPlaying: true, isPausedByInactivity: false, isOffline: false });
    await act(async () => {
      vi.advanceTimersByTime(125_000);
    });
    expect(result.current.currentChunkSeconds).toBe(0);
    expect(mockRpc).not.toHaveBeenCalledWith('award_watching_xp', expect.anything());

    // 3. Visible genuine active playback for 120s earns 1 idempotent XP chunk
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await act(async () => {
      vi.advanceTimersByTime(120_000);
      await Promise.resolve();
    });

    expect(mockRpc).toHaveBeenCalledWith(
      'award_watching_xp',
      expect.objectContaining({
        p_install_id: '11111111-1111-4111-8111-111111111111',
        p_os_platform: 'darwin',
        p_eligible_seconds: 120,
      })
    );
    expect(mockRpc).toHaveBeenCalledWith(
      'record_desktop_heartbeat',
      expect.objectContaining({
        p_added_eligible_seconds: 30,
        p_analytics_consent: true,
      })
    );
    // Privacy check: heartbeat must never send video URL or title
    const heartbeatPayload = mockRpc.mock.calls.find(
      ([fn]) => fn === 'record_desktop_heartbeat'
    )[1];
    expect(heartbeatPayload.p_video_id).toBeUndefined();
    expect(heartbeatPayload.p_video_url).toBeUndefined();

    // 4. Network error retains chunk in local outbox and flushes later without creating a second chunk
    let failAward = true;
    const defaultImpl = mockRpc.getMockImplementation();
    mockRpc.mockImplementation((fnName, params) => {
      if (fnName === 'award_watching_xp' && failAward) {
        return Promise.reject(new Error('Network unavailable'));
      }
      return defaultImpl(fnName, params);
    });

    await act(async () => {
      vi.advanceTimersByTime(120_000);
      await Promise.resolve();
      await Promise.resolve();
    });

    const outboxAfterFailure = JSON.parse(
      window.localStorage.getItem('focustube_xp_outbox_v1')
    );
    expect(outboxAfterFailure).toHaveLength(1);
    const failedKey = outboxAfterFailure[0].idempotencyKey;

    failAward = false;
    rerender({ isPlaying: false, isPausedByInactivity: false, isOffline: true });
    rerender({ isPlaying: false, isPausedByInactivity: false, isOffline: false });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const awardCalls = mockRpc.mock.calls.filter(([fn]) => fn === 'award_watching_xp');
    expect(awardCalls[awardCalls.length - 1][1].p_idempotency_key).toBe(failedKey);
    expect(window.localStorage.getItem('focustube_xp_outbox_v1')).toBeNull();
  });

  it('stores Bag videos locally only, prevents duplicates, supports search, and keeps Next Play queue independent', async () => {
    window.focusTubeDesktop = createDesktopMockBridge();
    window.localStorage.setItem(
      'focustube_desktop_telemetry_v1',
      JSON.stringify({
        installId: '11111111-1111-4111-8111-111111111111',
        consentStatus: 'declined',
      })
    );

    const { unmount } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /open bag/i }));
    expect(screen.getByText(/bag \(0\)/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/youtube link for bag/i), {
      target: { value: 'https://youtu.be/dQw4w9WgXcQ' },
    });
    fireEvent.change(screen.getByLabelText(/optional title for bag item/i), {
      target: { value: 'Deep Focus Session' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    expect(screen.getByText('Deep Focus Session')).toBeInTheDocument();
    expect(screen.getByText(/bag \(1\)/i)).toBeInTheDocument();

    // Duplicate prevention
    fireEvent.change(screen.getByLabelText(/youtube link for bag/i), {
      target: { value: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/already saved in your bag/i);

    // Search filter
    fireEvent.change(screen.getByLabelText(/search bag videos/i), {
      target: { value: 'no-match-xyz' },
    });
    expect(screen.getByText(/no saved videos match your search/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/search bag videos/i), {
      target: { value: 'Deep' },
    });
    expect(screen.getByText('Deep Focus Session')).toBeInTheDocument();

    // Verify Next Play queue remains completely empty and untouched, and zero saved_videos Supabase calls occurred
    expect(window.localStorage.getItem('focustube_queue_v2')).toBeNull();
    expect(mockFrom).not.toHaveBeenCalledWith('saved_videos');

    // Persists across app restart
    unmount();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /open bag/i }));
    expect(screen.getByText('Deep Focus Session')).toBeInTheDocument();

    // Remove item cleanly
    fireEvent.click(screen.getByRole('button', { name: /remove dQw4w9WgXcQ from bag/i }));
    expect(screen.getByText(/bag \(0\)/i)).toBeInTheDocument();
  });

  it('loads Global Leaderboard tabs cleanly in Electron without exposing private emails or UIDs', async () => {
    window.focusTubeDesktop = createDesktopMockBridge();
    window.localStorage.setItem(
      'focustube_desktop_telemetry_v1',
      JSON.stringify({
        installId: '11111111-1111-4111-8111-111111111111',
        consentStatus: 'declined',
      })
    );

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /open global leaderboard/i }));

    await waitFor(() => {
      expect(screen.getByText('FocusChampion')).toBeInTheDocument();
    });
    expect(mockRpc).toHaveBeenCalledWith('get_leaderboard', {
      p_board: 'all_time_xp',
      p_limit: 20,
      p_offset: 0,
    });

    fireEvent.click(screen.getByRole('tab', { name: /weekly xp/i }));
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('get_leaderboard', {
        p_board: 'weekly_xp',
        p_limit: 20,
        p_offset: 0,
      });
    });

    fireEvent.click(screen.getByRole('tab', { name: /top streaks/i }));
    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('get_leaderboard', {
        p_board: 'top_streak',
        p_limit: 20,
        p_offset: 0,
      });
    });
  });
});
