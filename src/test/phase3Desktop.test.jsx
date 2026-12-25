import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

describe('FOCUS.TUBE Phase 3 Desktop & Local Theme', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete window.focusTubeDesktop;
    delete document.documentElement.dataset.theme;
  });

  afterEach(() => {
    delete window.focusTubeDesktop;
    vi.restoreAllMocks();
  });

  it('hides Update Centre cleanly when running in a standard web browser (GitHub Pages)', () => {
    render(<App />);

    expect(screen.queryByRole('button', { name: /open update centre/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    expect(screen.queryByRole('button', { name: /update centre/i })).not.toBeInTheDocument();
  });

  it('persists local-only appearance theme across restarts while preserving existing settings', () => {
    const { unmount } = render(<App />);
    expect(document.documentElement.dataset.theme).toBe('midnight');

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    expect(screen.getByText(/saved locally on this device only/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Aurora' }));
    expect(document.documentElement.dataset.theme).toBe('aurora');

    const stored = JSON.parse(window.localStorage.getItem('focustube_settings_v1'));
    expect(stored).toMatchObject({
      defaultCinemaMode: true,
      rememberLastVideo: true,
      theme: 'aurora',
    });

    // Simulate app restart
    unmount();
    delete document.documentElement.dataset.theme;
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('aurora');
  });

  it('supports manual Update Centre workflow (check, available, download progress, restart, error & retry) in Electron', async () => {
    let statusListener = null;

    const mockBridge = {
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
      checkForUpdates: vi.fn().mockImplementation(async () => {
        const next = {
          status: 'available',
          currentVersion: '1.0.0',
          availableVersion: '1.1.0',
          releaseNotes: 'Performance improvements',
          progress: 0,
          error: null,
          platform: 'darwin',
        };
        statusListener?.(next);
        return next;
      }),
      downloadUpdate: vi.fn().mockImplementation(async () => {
        statusListener?.({
          status: 'downloading',
          currentVersion: '1.0.0',
          availableVersion: '1.1.0',
          progress: 64,
          bytesPerSecond: 1024 * 1024 * 2,
          error: null,
          platform: 'darwin',
        });
        const done = {
          status: 'downloaded',
          currentVersion: '1.0.0',
          availableVersion: '1.1.0',
          progress: 100,
          error: null,
          platform: 'darwin',
        };
        statusListener?.(done);
        return done;
      }),
      installUpdate: vi.fn().mockResolvedValue({ ok: true }),
      onUpdaterStatus: vi.fn((cb) => {
        statusListener = cb;
        return () => {
          statusListener = null;
        };
      }),
    };

    window.focusTubeDesktop = mockBridge;

    render(<App />);
    await act(async () => {});

    // Navbar Update Centre button is shown ONLY in desktop mode
    fireEvent.click(screen.getByRole('button', { name: /open update centre/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Update Centre');
    expect(dialog).toHaveTextContent('v1.0.0');

    // Manual Check for Updates -> Available v1.1.0
    fireEvent.click(screen.getByRole('button', { name: /check for updates/i }));
    await act(async () => {});
    expect(mockBridge.checkForUpdates).toHaveBeenCalledTimes(1);
    expect(dialog).toHaveTextContent('Update v1.1.0 is available.');

    // Simulate download progress -> Downloaded -> Restart to Install
    fireEvent.click(screen.getByRole('button', { name: /download update/i }));
    await act(async () => {});
    expect(mockBridge.downloadUpdate).toHaveBeenCalledTimes(1);
    expect(dialog).toHaveTextContent('downloaded and ready to install.');

    fireEvent.click(screen.getByRole('button', { name: /restart to install/i }));
    await act(async () => {});
    expect(mockBridge.installUpdate).toHaveBeenCalledTimes(1);

    // Simulate Error + Retry
    act(() => {
      statusListener?.({
        status: 'error',
        currentVersion: '1.0.0',
        availableVersion: null,
        error: 'Network check failed',
        platform: 'darwin',
      });
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Network check failed');

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    await act(async () => {});
    expect(mockBridge.checkForUpdates).toHaveBeenCalledTimes(2);
  });
});
