import { Settings } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { FocusTubeLogo } from './FocusTubeLogo';

/**
 * Thinner, lighter floating Liquid Glass navigation pill for the homepage.
 */
export function Navbar({ onOpenSettings }) {
  return (
    <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5">
      <div
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-nav rounded-full px-4 sm:px-5 py-2 flex items-center justify-between"
      >
        <div className="flex items-center gap-2.5 select-none">
          <FocusTubeLogo className="w-9 h-9 shrink-0" />
          <span className="text-base sm:text-lg font-semibold tracking-tight text-white/95">
            FOCUS<span className="text-blue-300">.TUBE</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          onPointerMove={handleLiquidPointerMove}
          onPointerLeave={handleLiquidPointerLeave}
          aria-label="Open settings"
          title="Settings"
          className="liquid-glass-circle inline-flex items-center justify-center w-9 h-9 rounded-full text-zinc-200 hover:text-white cursor-pointer"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
