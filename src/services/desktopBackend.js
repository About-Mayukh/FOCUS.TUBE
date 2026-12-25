import { getSupabaseClient } from './supabaseClient';
import { isElectron } from '../utils/platform';

export const DEFAULT_GAMIFICATION_CONFIG = {
  xp_per_chunk: 10,
  chunk_seconds: 120,
  daily_qualifying_seconds: 120,
  max_daily_xp: 2400,
  streak_timezone: 'Asia/Kolkata',
};

function normalizeDesktopPlatform(platform) {
  if (platform === 'win32' || platform === 'darwin') return platform;
  return null;
}

export async function getDesktopAuthSession() {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return data?.session || null;
}

export function subscribeDesktopAuth(callback) {
  const client = getSupabaseClient();
  if (!client) return () => {};
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    callback(session || null);
  });
  return () => data?.subscription?.unsubscribe();
}

export async function signInDesktopAccount(email, password) {
  const client = getSupabaseClient();
  if (!client) throw new Error('Desktop account sign-in is only available in FOCUS.TUBE Desktop.');
  const { data, error } = await client.auth.signInWithPassword({
    email: String(email || '').trim(),
    password: String(password || ''),
  });
  if (error) throw error;
  return data;
}

export async function signUpDesktopAccount(email, password, displayName) {
  const client = getSupabaseClient();
  if (!client) throw new Error('Desktop account registration is only available in FOCUS.TUBE Desktop.');
  const safeName = String(displayName || 'FocusViewer').trim().slice(0, 32) || 'FocusViewer';
  const { data, error } = await client.auth.signUp({
    email: String(email || '').trim(),
    password: String(password || ''),
    options: {
      data: {
        display_name: safeName,
      },
    },
  });
  if (error) throw error;
  return data;
}

export async function signOutDesktopAccount() {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function updateDesktopDisplayName(userId, displayName) {
  const client = getSupabaseClient();
  if (!client || !userId) throw new Error('Sign in required.');
  const safeName = String(displayName || '').trim().slice(0, 32);
  if (safeName.length < 2) {
    throw new Error('Display name must be between 2 and 32 characters.');
  }
  const { data, error } = await client
    .from('users')
    .update({ display_name: safeName })
    .eq('id', userId)
    .select('id, display_name, total_xp, level, current_streak, longest_streak, last_qualifying_date')
    .single();
  if (error) throw error;
  return data;
}

export async function fetchGamificationConfig() {
  const client = getSupabaseClient();
  if (!client) return { ...DEFAULT_GAMIFICATION_CONFIG };
  try {
    const { data, error } = await client
      .from('gamification_config')
      .select('xp_per_chunk, chunk_seconds, daily_qualifying_seconds, max_daily_xp, streak_timezone')
      .eq('id', 1)
      .maybeSingle();
    if (error || !data) return { ...DEFAULT_GAMIFICATION_CONFIG };
    return { ...DEFAULT_GAMIFICATION_CONFIG, ...data };
  } catch {
    return { ...DEFAULT_GAMIFICATION_CONFIG };
  }
}

export async function fetchUserProgressBundle(userId) {
  const client = getSupabaseClient();
  if (!client || !userId) return null;

  const [profileRes, txRes, streakRes, config] = await Promise.all([
    client
      .from('users')
      .select('id, display_name, total_xp, level, current_streak, longest_streak, last_qualifying_date')
      .eq('id', userId)
      .maybeSingle(),
    client
      .from('xp_transactions')
      .select('id, video_id, eligible_seconds, xp_awarded, reason, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
    client
      .from('streak_records')
      .select('id, streak_date, qualifying_seconds, streak_value, created_at')
      .eq('user_id', userId)
      .order('streak_date', { ascending: false })
      .limit(14),
    fetchGamificationConfig(),
  ]);

  if (profileRes.error) throw profileRes.error;

  return {
    profile: profileRes.data || {
      id: userId,
      display_name: 'FocusViewer',
      total_xp: 0,
      level: 1,
      current_streak: 0,
      longest_streak: 0,
      last_qualifying_date: null,
    },
    transactions: txRes.error ? [] : txRes.data || [],
    streaks: streakRes.error ? [] : streakRes.data || [],
    config,
  };
}

export async function sendDesktopHeartbeat({
  installId,
  platform,
  arch,
  version,
  sessionToken,
  addedEligibleSeconds = 0,
  consentStatus = 'pending',
}) {
  if (!isElectron() || consentStatus !== 'accepted') {
    return { ok: false, skipped: true };
  }
  const normalizedOs = normalizeDesktopPlatform(platform);
  if (!normalizedOs || !installId || !version) {
    return { ok: false, skipped: true };
  }

  const client = getSupabaseClient();
  if (!client) return { ok: false, skipped: true };

  const { data, error } = await client.rpc('record_desktop_heartbeat', {
    p_install_id: installId,
    p_os_platform: normalizedOs,
    p_os_arch: arch || null,
    p_app_version: version,
    p_session_token: sessionToken,
    p_added_eligible_seconds: Math.max(0, Math.round(addedEligibleSeconds)),
    p_analytics_consent: true,
  });

  if (error) throw error;
  return data;
}

export async function submitWatchingXpChunk({
  installId,
  platform,
  version,
  sessionToken,
  videoId,
  eligibleSeconds,
  idempotencyKey,
}) {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('XP sync is available strictly in FOCUS.TUBE Desktop.');
  }

  const normalizedOs = normalizeDesktopPlatform(platform) || 'darwin';

  const { data, error } = await client.rpc('award_watching_xp', {
    p_install_id: installId,
    p_os_platform: normalizedOs,
    p_app_version: version || '1.0.0',
    p_session_token: sessionToken,
    p_video_id: videoId || null,
    p_eligible_seconds: Math.round(eligibleSeconds),
    p_idempotency_key: idempotencyKey,
  });

  if (error) throw error;
  return data;
}

export async function fetchGlobalLeaderboard({
  board = 'all_time_xp',
  limit = 20,
  offset = 0,
} = {}) {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client.rpc('get_leaderboard', {
    p_board: board,
    p_limit: limit,
    p_offset: offset,
  });

  if (error) throw error;
  return Array.isArray(data) ? data : [];
}
