import { useEffect } from 'react';
import { Award, Calendar, Flame, Trophy, User, X, Zap } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import { formatPlaybackTime } from '../utils/youtube';

/**
 * Liquid Glass Progress Modal showing current XP, level progress bar, XP history,
 * current/longest streak, daily progress, and streak history for FOCUS.TUBE Desktop.
 */
export function ProgressModal({
  isOpen,
  session,
  progressBundle,
  currentChunkSeconds = 0,
  chunkTargetSeconds = 120,
  pendingOutboxCount = 0,
  onOpenAccount,
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const profile = progressBundle?.profile;
  const transactions = progressBundle?.transactions || [];
  const streaks = progressBundle?.streaks || [];
  const config = progressBundle?.config || { xp_per_chunk: 10, chunk_seconds: 120 };

  const totalXp = profile?.total_xp || 0;
  const level = profile?.level || Math.max(1, Math.floor(totalXp / 100) + 1);
  const xpIntoLevel = totalXp % 100;
  const currentStreak = profile?.current_streak || 0;
  const longestStreak = profile?.longest_streak || 0;

  const dailyPct = Math.min(100, Math.round((currentChunkSeconds / chunkTargetSeconds) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="progress-modal-heading"
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-modal w-full max-w-lg max-h-[85vh] flex flex-col rounded-[26px] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-blue-400/15 border border-blue-200/30 text-blue-200 inline-flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </span>
            <div>
              <h2 id="progress-modal-heading" className="text-base sm:text-lg font-semibold text-white">
                XP &amp; Daily Streaks
              </h2>
              <p className="text-xs text-zinc-300/75">
                {config.xp_per_chunk} XP per {Math.round(config.chunk_seconds / 60)} min of active playback
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close XP and Streaks"
            className="liquid-glass-circle w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-200 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto space-y-4 pr-1">
          {!session?.user ? (
            <div className="rounded-2xl border border-blue-300/25 bg-blue-500/10 p-4 text-center space-y-3">
              <p className="text-sm text-zinc-100">
                Sign in with your desktop account to earn server-verified XP, build daily streaks, and join the Global Leaderboard.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAccount();
                }}
                className="liquid-glass-blue h-10 px-5 rounded-full text-sm font-medium text-white inline-flex items-center gap-2 cursor-pointer"
              >
                <User className="w-4 h-4" />
                <span>Sign In / Create Account</span>
              </button>
            </div>
          ) : (
            <>
              {/* Level & XP Card */}
              <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-zinc-400">Current Level</p>
                    <p className="text-xl font-semibold text-white">Level {level}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-zinc-400">Total XP Earned</p>
                    <p className="text-xl font-semibold text-blue-200 tabular-nums">{totalXp} XP</p>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-zinc-300/80 mb-1">
                    <span>Next level progress</span>
                    <span className="tabular-nums">{xpIntoLevel} / 100 XP</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-400 transition-all duration-300"
                      style={{ width: `${xpIntoLevel}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Streak & Daily Progress Cards */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-amber-200 mb-1">
                    <Flame className="w-3.5 h-3.5" />
                    <span>Current Streak</span>
                  </div>
                  <p className="text-lg font-semibold text-white tabular-nums">
                    {currentStreak} {currentStreak === 1 ? 'day' : 'days'}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs text-blue-200 mb-1">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Longest Streak</span>
                  </div>
                  <p className="text-lg font-semibold text-white tabular-nums">
                    {longestStreak} {longestStreak === 1 ? 'day' : 'days'}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-300">Active chunk progress</span>
                  <span className="text-blue-200 tabular-nums">
                    {formatPlaybackTime(currentChunkSeconds)} / {formatPlaybackTime(chunkTargetSeconds)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                    style={{ width: `${dailyPct}%` }}
                  />
                </div>
                {pendingOutboxCount > 0 && (
                  <p className="text-[11px] text-amber-200/85">
                    {pendingOutboxCount} offline watch chunk(s) queued to sync when online.
                  </p>
                )}
              </div>

              {/* XP History */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                  <Award className="w-3.5 h-3.5 text-blue-300" />
                  <span>Recent XP History</span>
                </div>
                {transactions.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-2">
                    Watch any video continuously for 2 minutes to earn your first XP reward.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {transactions.slice(0, 8).map((tx) => (
                      <div
                        key={tx.id}
                        className="rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="text-zinc-100 font-medium">
                            +{tx.xp_awarded} XP
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            {tx.video_id ? `Video ${tx.video_id}` : 'Eligible watch'} ·{' '}
                            {formatPlaybackTime(tx.eligible_seconds)}
                          </p>
                        </div>
                        <span className="text-[11px] text-zinc-400">
                          {new Date(tx.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Streak History */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                  <Calendar className="w-3.5 h-3.5 text-amber-300" />
                  <span>Streak History</span>
                </div>
                {streaks.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-1">No qualifying streak days recorded yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {streaks.slice(0, 10).map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl border border-white/10 bg-white/[0.025] px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="text-zinc-200 font-medium">{rec.streak_date}</span>
                        <span className="text-amber-200 ml-1.5">Day {rec.streak_value}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
