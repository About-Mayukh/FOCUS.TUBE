import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

describe('FocusTube Core Flows', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders distraction-free homepage and validates URLs', () => {
    render(<App />);

    expect(screen.getByRole('banner')).toHaveTextContent('FOCUS.TUBE');
    expect(screen.getByRole('heading', { name: /your video\. your space\./i })).toBeInTheDocument();
    expect(screen.getByText(/watch without the distractions\./i)).toBeInTheDocument();

    // Verify Developer Details & secure portfolio link on Homepage
    expect(screen.getByText('Mayukh Dey')).toBeInTheDocument();
    expect(screen.getByText('Designed & Developed by Mayukh Dey')).toBeInTheDocument();
    const portfolioLink = screen.getByRole('link', { name: /explore my portfolio/i });
    expect(portfolioLink).toHaveAttribute('href', 'https://about-mayukh.github.io/ABOUT-ME/');
    expect(portfolioLink).toHaveAttribute('target', '_blank');
    expect(portfolioLink).toHaveAttribute('rel', 'noopener noreferrer');

    const input = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(input, { target: { value: 'https://example.com/not-youtube' } });
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/valid youtube link/i);

    fireEvent.click(screen.getByRole('button', { name: /clear video link/i }));
    expect(input).toHaveValue('');
  });

  it('handles embedding-restricted player errors gracefully', async () => {
    class ErrorYTPlayer {
      constructor(_el, options) {
        this.destroy = vi.fn();
        queueMicrotask(() => {
          options.events?.onError?.({ data: 150 });
        });
      }
    }

    window.YT = { Player: ErrorYTPlayer };

    render(<App />);

    const input = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(input, {
      target: { value: 'https://youtu.be/dQw4w9WgXcQ' },
    });
    fireEvent.submit(input.closest('form'));

    await act(async () => {});

    expect(screen.getByRole('alert')).toHaveTextContent(/embedding is disabled/i);
    expect(screen.getByRole('button', { name: /back home/i })).toBeInTheDocument();
  });

  it('persists last pasted URL and lets settings clear it', async () => {
    class SimpleYTPlayer {
      constructor(_el, options) {
        this.destroy = vi.fn();
        this.getDuration = () => 120;
        this.getCurrentTime = () => 0;
        this.getVolume = () => 100;
        this.isMuted = () => false;
        this.getPlaybackRate = () => 1;
        this.getAvailablePlaybackRates = () => [1];
        this.playVideo = vi.fn();
        this.getPlayerState = () => 1;
        queueMicrotask(() => {
          options.events?.onReady?.({ target: this });
        });
      }
    }

    window.YT = { Player: SimpleYTPlayer };

    render(<App />);

    const input = screen.getByPlaceholderText(/paste your youtube video link here/i);
    fireEvent.change(input, {
      target: { value: 'https://www.youtube.com/shorts/aqz-KE-bpKQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /play video/i }));

    await act(async () => {});

    expect(window.localStorage.getItem('focustube_last_url_v1')).toBe(
      'https://www.youtube.com/watch?v=aqz-KE-bpKQ'
    );

    // Go home (protected by confirmation dialog) and open settings to clear saved video
    fireEvent.click(screen.getByRole('button', { name: /back to home/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to Home' }));
    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^clear$/i }));
    expect(window.localStorage.getItem('focustube_last_url_v1')).toBeNull();
  });
});
