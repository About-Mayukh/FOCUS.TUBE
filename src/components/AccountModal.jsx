import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, LogOut, User, X } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';
import {
  signInDesktopAccount,
  signOutDesktopAccount,
  signUpDesktopAccount,
  updateDesktopDisplayName,
} from '../services/desktopBackend';

/**
 * Desktop-only Supabase Account Modal (Email + Password sign-in / registration / display name).
 */
export function AccountModal({ isOpen, session, profile, onClose, onProfileUpdated }) {
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [editName, setEditName] = useState(profile?.display_name || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setEditName(profile?.display_name || '');
  }, [profile?.display_name]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const user = session?.user || null;

  const handleAuthSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');

    if (!email.trim() || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    if (mode === 'signup' && displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        await signInDesktopAccount(email, password);
        setPassword('');
        onClose();
      } else {
        const res = await signUpDesktopAccount(email, password, displayName);
        setPassword('');
        if (res?.session) {
          onClose();
        } else {
          setNotice('Account created. Check your email to verify your address before signing in.');
          setMode('signin');
        }
      }
    } catch (err) {
      setError(err?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveName = async (event) => {
    event.preventDefault();
    if (!user?.id) return;
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const updated = await updateDesktopDisplayName(user.id, editName);
      onProfileUpdated?.(updated);
      setNotice('Display name updated.');
    } catch (err) {
      setError(err?.message || 'Unable to update display name.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signOutDesktopAccount();
      onClose();
    } catch (err) {
      setError(err?.message || 'Unable to sign out.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-heading"
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-modal w-full max-w-md rounded-[26px] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-blue-400/15 border border-blue-200/30 text-blue-200 inline-flex items-center justify-center">
              <User className="w-4 h-4" />
            </span>
            <div>
              <h2 id="account-modal-heading" className="text-base sm:text-lg font-semibold text-white">
                {user ? 'Desktop Account' : mode === 'signin' ? 'Sign In' : 'Create Account'}
              </h2>
              <p className="text-xs text-zinc-300/75">
                {user ? 'Earn verified XP, daily streaks & leaderboard rank' : 'Optional · Local player & Bag work offline'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="liquid-glass-circle w-8 h-8 rounded-full inline-flex items-center justify-center text-zinc-200 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-rose-300/30 bg-rose-500/15 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-100"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-4 rounded-2xl border border-emerald-300/30 bg-emerald-500/15 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-100"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-300" />
            <span>{notice}</span>
          </div>
        )}

        {user ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-3 text-xs space-y-1">
              <p className="text-zinc-400">Signed in as</p>
              <p className="text-sm font-medium text-white truncate">{user.email}</p>
            </div>

            <form onSubmit={handleSaveName} className="space-y-2.5">
              <label htmlFor="desktop-display-name" className="block text-xs text-zinc-300">
                Leaderboard display name
              </label>
              <div className="flex gap-2">
                <input
                  id="desktop-display-name"
                  type="text"
                  maxLength={32}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="liquid-glass-inset flex-1 h-10 px-3 rounded-xl text-sm text-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="liquid-glass-blue h-10 px-4 rounded-full text-xs font-medium text-white cursor-pointer disabled:opacity-60"
                >
                  Save
                </button>
              </div>
            </form>

            <div className="border-t border-white/10 pt-4 flex justify-end">
              <button
                type="button"
                disabled={loading}
                onClick={handleSignOut}
                className="liquid-glass-btn h-10 px-4 rounded-full text-xs font-medium text-rose-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-display-name" className="block text-xs text-zinc-300 mb-1">
                  Display name
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  maxLength={32}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your public leaderboard name"
                  className="liquid-glass-inset w-full h-11 px-3.5 rounded-xl text-sm text-white placeholder:text-zinc-400/60 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs text-zinc-300 mb-1">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="liquid-glass-inset w-full h-11 px-3.5 rounded-xl text-sm text-white placeholder:text-zinc-400/60 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs text-zinc-300 mb-1">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="liquid-glass-inset w-full h-11 px-3.5 rounded-xl text-sm text-white placeholder:text-zinc-400/60 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="liquid-glass-blue w-full h-11 rounded-full text-sm font-medium text-white cursor-pointer disabled:opacity-60"
            >
              {loading
                ? 'Please wait…'
                : mode === 'signin'
                  ? 'Sign In'
                  : 'Create Desktop Account'}
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setMode((prev) => (prev === 'signin' ? 'signup' : 'signin'));
                  setError('');
                  setNotice('');
                }}
                className="text-xs text-blue-200 hover:text-white transition-colors cursor-pointer"
              >
                {mode === 'signin'
                  ? 'Need an account? Sign up'
                  : 'Already have an account? Sign in'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
