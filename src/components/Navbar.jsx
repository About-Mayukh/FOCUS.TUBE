import { ArrowDownToLine, Bookmark, Flame, Settings, Trophy, User } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { FocusTubeLogo } from './FocusTubeLogo';
import { isElectron } from '../utils/platform';

/**
 * Thinner, lighter floating Liquid Glass navigation pill for the homepage.
 * Desktop-only controls (Bag, Global Leaderboard, Progress, Account, Updates)
 * render exclusively inside Electron and never appear on the web version.
 */
export function Navbar({
  onOpenSettings,
  onOpenUpdateCentre,
  hasPendingUpdate = false,
  onOpenBag,
  bagCount = 0,
  onOpenLeaderboard,
  onOpenProgress,
  totalXp = 0,
  currentStreak = 0,
  onOpenAccount,
  displayName = '',
  isSignedIn = false,
}) {
  const desktop = isElectron();
  const showDesktopUpdater = desktop && typeof onOpenUpdateCentre === 'function';
  return (
    <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5">
      <div
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-nav rounded-full px-4 sm:px-5 py-2 flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2.5 select-none shrink-0">
          <FocusTubeLogo className="w-9 h-9 shrink-0" />
          <span className="text-base sm:text-lg font-semibold tracking-tight text-white/95">
            FOCUS<span className="text-blue-300">.TUBE</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
          {desktop && typeof onOpenBag === 'function' && (
            <button
              type="button"
              onClick={onOpenBag}
              onPointerMove={handleLiquidPointerMove}
              onPointerLeave={handleLiquidPointerLeave}
              aria-label="Open Bag"
              title="Bag — Saved Videos"
              className="liquid-glass-btn relative inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full text-xs font-medium text-zinc-100 hover:text-white cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5 text-blue-200" />
              <span className="hidden md:inline">Bag</span>
              {bagCount > 0 && (
                <span className="text-[11px] text-blue-200 tabular-nums">{bagCount}</span>
              )}
            </button>
          )}

          {desktop && typeof onOpenLeaderboard === 'function' && (
            <button
              type="button"
              onClick={onOpenLeaderboard}
              onPointerMove={handleLiquidPointerMove}
              onPointerLeave={handleLiquidPointerLeave}
              aria-label="Open Global Leaderboard"
              title="Global Leaderboard"
              className="liquid-glass-btn inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full text-xs font-medium text-zinc-100 hover:text-white cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-200" />
              <span className="hidden md:inline">Global</span>
            </button>
          )}

          {desktop && typeof onOpenProgress === 'function' && (
            <button
              type="button"
              onClick={onOpenProgress}
              onPointerMove={handleLiquidPointerMove}
              onPointerLeave={handleLiquidPointerLeave}
              aria-label="Open XP and Streak Progress"
              title="XP & Daily Streak"
              className="liquid-glass-btn inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full text-xs font-medium text-zinc-100 hover:text-white cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5 text-amber-300" />
              <span className="tabular-nums">{totalXp} XP</span>
              {currentStreak > 0 && (
                <span className="hidden sm:inline text-amber-200 tabular-nums">
                  · {currentStreak}d
                </span>
              )}
            </button>
          )}

          {desktop && typeof onOpenAccount === 'function' && (
            <button
              type="button"
              onClick={onOpenAccount}
              onPointerMove={handleLiquidPointerMove}
              onPointerLeave={handleLiquidPointerLeave}
              aria-label={isSignedIn ? 'Open account' : 'Sign in to desktop account'}
              title={isSignedIn ? 'Account' : 'Sign In'}
              className="liquid-glass-btn inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full text-xs font-medium text-zinc-100 hover:text-white cursor-pointer"
            >
              <User className="w-3.5 h-3.5 text-blue-200" />
              <span className="hidden sm:inline max-w-[100px] truncate">
                {isSignedIn ? displayName || 'Account' : 'Sign In'}
              </span>
            </button>
          )}

          {showDesktopUpdater && (
            <button
              type="button"
              onClick={onOpenUpdateCentre}
              onPointerMove={handleLiquidPointerMove}
              onPointerLeave={handleLiquidPointerLeave}
              aria-label="Open Update Centre"
              title="Update Centre"
              className="liquid-glass-btn relative inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full text-xs font-medium text-zinc-100 hover:text-white cursor-pointer"
            >
              <ArrowDownToLine className="w-3.5 h-3.5 text-blue-200" />
              <span className="hidden lg:inline">Updates</span>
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
            className="liquid-glass-circle inline-flex items-center justify-center w-9 h-9 rounded-full text-zinc-200 hover:text-white cursor-pointer shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
