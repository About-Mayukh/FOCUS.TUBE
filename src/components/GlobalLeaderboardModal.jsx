import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Flame, Globe, RefreshCw, Trophy, X } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { fetchGlobalLeaderboard } from '../services/desktopBackend';

const PAGE_SIZE = 20;

const BOARD_TABS = [
  { id: 'all_time_xp', label: 'All-Time XP' },
  { id: 'weekly_xp', label: 'Weekly XP' },
  { id: 'top_streak', label: 'Top Streaks' },
];

/**
 * Desktop-only Global Leaderboard modal displaying paginated rankings from Supabase.
 * Exposes zero emails, internal UIDs, or editable XP/streak controls.
 */
export function GlobalLeaderboardModal({ isOpen, onClose }) {
  const [board, setBoard] = useState('all_time_xp');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadBoard = useCallback(async (targetBoard, targetPage) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchGlobalLeaderboard({
        board: targetBoard,
        limit: PAGE_SIZE,
        offset: targetPage * PAGE_SIZE,
      });
      setRows(data);
    } catch (err) {
      setError(err?.message || 'Unable to load Global Leaderboard right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    loadBoard(board, page);
    return undefined;
  }, [isOpen, board, page, loadBoard]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="global-leaderboard-heading"
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-modal w-full max-w-xl max-h-[86vh] flex flex-col rounded-[26px] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-blue-400/15 border border-blue-200/30 text-blue-200 inline-flex items-center justify-center">
              <Globe className="w-4 h-4" />
            </span>
            <div>
              <h2 id="global-leaderboard-heading" className="text-base sm:text-lg font-semibold text-white">
                Global Leaderboard
              </h2>
              <p className="text-xs text-zinc-300/75">
                Server-verified desktop focus rankings
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => loadBoard(board, page)}
              aria-label="Refresh leaderboard"
              className="liquid-glass-circle w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-200 hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Global Leaderboard"
              className="liquid-glass-circle w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-200 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-2 mb-4 shrink-0" role="tablist" aria-label="Leaderboard category">
          {BOARD_TABS.map((tab) => {
            const active = board === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setBoard(tab.id);
                  setPage(0);
                }}
                className={`h-9 px-4 rounded-full text-xs font-medium cursor-pointer transition-all ${
                  active ? 'liquid-glass-blue text-white' : 'liquid-glass-btn text-zinc-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-3 rounded-2xl border border-rose-300/30 bg-rose-500/15 px-3.5 py-2.5 flex items-center gap-2 text-xs text-rose-100 shrink-0"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
            <span>{error}</span>
          </div>
        )}

        {/* Leaderboard Rows */}
        <div className="overflow-y-auto flex-1 space-y-1.5 pr-1">
          {loading && rows.length === 0 ? (
            <p className="text-xs text-zinc-400 text-center py-8">Loading rankings…</p>
          ) : rows.length === 0 ? (
            <p className="text-xs text-zinc-400 text-center py-8">
              No rankings recorded for this period yet.
            </p>
          ) : (
            rows.map((entry) => (
              <div
                key={`${entry.rank}-${entry.display_name}`}
                className="rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 text-center font-semibold text-blue-200 tabular-nums shrink-0">
                    #{entry.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="text-white font-medium truncate">{entry.display_name}</p>
                    <p className="text-[11px] text-zinc-400">Level {entry.level}</p>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0 text-right tabular-nums">
                  <div>
                    <p className="text-zinc-100 font-semibold inline-flex items-center gap-1">
                      <Trophy className="w-3.5 h-3.5 text-blue-300" />
                      <span>{board === 'weekly_xp' ? `${entry.weekly_xp} XP` : `${entry.total_xp} XP`}</span>
                    </p>
                    {board === 'weekly_xp' && (
                      <p className="text-[10px] text-zinc-400">All-time {entry.total_xp}</p>
                    )}
                  </div>
                  <div className="min-w-[64px]">
                    <p className="text-amber-200 font-medium inline-flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5" />
                      <span>{entry.current_streak}d</span>
                    </p>
                    <p className="text-[10px] text-zinc-400">Best {entry.longest_streak}d</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between pt-4 border-t border-white/10 mt-3 shrink-0 text-xs text-zinc-300">
          <span>Page {page + 1}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0 || loading}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="liquid-glass-btn h-8 px-3 rounded-full inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={rows.length < PAGE_SIZE || loading}
              onClick={() => setPage((p) => p + 1)}
              className="liquid-glass-btn h-8 px-3 rounded-full inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
