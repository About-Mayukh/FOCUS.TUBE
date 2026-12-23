import { act, render, screen, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthorizedAdScreen } from '../components/AuthorizedAdScreen';
import { useAuthorizedPlayback } from '../hooks/useAuthorizedPlayback';
import { createAuthorizedAdProvider } from '../utils/authorizedAdProvider';

function AuthorizedPlaybackHarness() {
  const { adState, startAuthorizedAd, skipAuthorizedAd } = useAuthorizedPlayback();

  return (
    <div>
      <button
        type="button"
        onClick={() =>
          startAuthorizedAd(
            createAuthorizedAdProvider({
              durationSeconds: 5,
              skippable: false,
            })
          )
        }
      >
        Start Non-Skippable
      </button>

      <button
        type="button"
        onClick={() =>
          startAuthorizedAd(
            createAuthorizedAdProvider({
              durationSeconds: 8,
              skippable: true,
              skipAfterSeconds: 3,
            })
          )
        }
      >
        Start Skippable
      </button>

      <div data-testid="video-surface">
        {adState.isActive ? 'Ad Playing' : 'Normal Video Playback'}
      </div>

      <AuthorizedAdScreen adState={adState} onSkip={skipAuthorizedAd} />
    </div>
  );
}

describe('Authorized Advertisement Experience', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders normal video playback without advertisements by default', () => {
    render(<AuthorizedPlaybackHarness />);
    expect(screen.getByTestId('video-surface')).toHaveTextContent('Normal Video Playback');
    expect(screen.queryByRole('region', { name: /authorized advertisement/i })).not.toBeInTheDocument();
  });

  it('handles authorized non-skippable advertisements, countdown sync, and completion', () => {
    render(<AuthorizedPlaybackHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Start Non-Skippable' }));

    const adRegion = screen.getByRole('region', { name: /authorized advertisement/i });
    expect(adRegion).toHaveClass('bg-black');
    expect(screen.getByText('Advertisement')).toBeInTheDocument();
    expect(screen.getByTestId('authorized-ad-countdown')).toHaveTextContent('0:05');
    expect(within(adRegion).queryByRole('button', { name: /skip/i })).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('authorized-ad-countdown')).toHaveTextContent('0:03');

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    // Automatically returns to video when ad finishes
    expect(screen.queryByRole('region', { name: /authorized advertisement/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('video-surface')).toHaveTextContent('Normal Video Playback');
  });

  it('keeps skip button disabled until provider skip-enabled event, then allows skipping', () => {
    render(<AuthorizedPlaybackHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Start Skippable' }));

    expect(screen.getByTestId('authorized-ad-countdown')).toHaveTextContent('0:08');

    const skipButton = screen.getByRole('button', { name: /skip available soon/i });
    expect(skipButton).toBeDisabled();

    // Advance 2 seconds: still disabled (skipAfterSeconds is 3)
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('authorized-ad-countdown')).toHaveTextContent('0:06');
    expect(screen.getByRole('button', { name: /skip available soon/i })).toBeDisabled();

    // Advance 1 more second: provider emits adSkipEnabled
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('authorized-ad-countdown')).toHaveTextContent('0:05');

    const activeSkipButton = screen.getByRole('button', { name: /skip ad/i });
    expect(activeSkipButton).toBeEnabled();

    fireEvent.click(activeSkipButton);

    expect(screen.queryByRole('region', { name: /authorized advertisement/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('video-surface')).toHaveTextContent('Normal Video Playback');
  });
});
