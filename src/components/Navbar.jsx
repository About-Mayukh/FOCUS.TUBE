import { ArrowDownToLine, Settings } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { FocusTubeLogo } from './FocusTubeLogo';
import { isElectron } from '../utils/platform';

/**
 * Thinner, lighter floating Liquid Glass navigation pill for the homepage.
 */
export function Navbar({ onOpenSettings, onOpenUpdateCentre, hasPendingUpdate = false }) {
  const showDesktopUpdater = isElectron() && typeof onOpenUpdateCentre === 'function';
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

        <div className="flex items-center gap-2">
          {showDesktopUpdater && (
            <button
              type="button"
              onClick={onOpenUpdateCentre}
              onPointerMove={handleLiquidPointerMove}
              onPointerLeave={handleLiquidPointerLeave}
              aria-label="Open Update Centre"
              title="Update Centre"
              className="liquid-glass-btn relative inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-medium text-zinc-100 hover:text-white cursor-pointer"
            >
              <ArrowDownToLine className="w-3.5 h-3.5 text-blue-200" />
              <span className="hidden sm:inline">Updates</span>
              {hasPendingUpdate && (
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-blue-400"
                />
              )}
            </button>
          )}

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
      </div>
    </header>
  );
}
