-- =============================================================================
-- FOCUS.TUBE — Phase 3 Pre-Flight Migration: Daily Streak Timezone = Asia/Kolkata
-- Run in Supabase Dashboard → SQL Editor with Role = `postgres`.
-- Does NOT touch `saved_videos` or any existing user rows.
-- =============================================================================

UPDATE public.gamification_config
   SET streak_timezone = 'Asia/Kolkata',
       updated_at = now()
 WHERE id = 1;

-- Verify updated configuration
SELECT id, xp_per_chunk, chunk_seconds, daily_qualifying_seconds, max_daily_xp, streak_timezone, updated_at
  FROM public.gamification_config
 WHERE id = 1;
