import { Code2, ExternalLink } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';

/**
 * Slim floating Liquid Glass Developer Details & Footer section for the homepage.
 */
export function DeveloperDetails() {
  return (
    <footer className="w-full max-w-2xl mx-auto px-4 sm:px-6 pb-8 pt-2">
      <div
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-slim rounded-3xl px-4 sm:px-5 py-3 flex flex-col sm:flex-row items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <span
            className="w-9 h-9 rounded-full bg-blue-400/14 border border-blue-200/25 text-blue-200 inline-flex items-center justify-center shrink-0 shadow-inner shadow-white/10"
            aria-hidden="true"
          >
            <Code2 className="w-4 h-4" />
          </span>
          <div className="text-center sm:text-left">
            <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-400 font-medium">
              Developer
            </p>
            <p className="text-sm font-medium text-white/95">Mayukh Dey</p>
          </div>
        </div>

        <a
          href="https://about-mayukh.github.io/ABOUT-ME/"
          target="_blank"
          rel="noopener noreferrer"
          onPointerMove={handleLiquidPointerMove}
          onPointerLeave={handleLiquidPointerLeave}
          className="liquid-glass-btn h-9 px-4 rounded-full text-xs sm:text-sm font-medium text-zinc-100 hover:text-white inline-flex items-center gap-2"
        >
          <span>Explore My Portfolio</span>
          <ExternalLink className="w-3.5 h-3.5 text-blue-200" aria-hidden="true" />
        </a>
      </div>

      <p className="mt-3.5 text-center text-xs text-zinc-400/75">
        Designed &amp; Developed by Mayukh Dey
      </p>
    </footer>
  );
}
