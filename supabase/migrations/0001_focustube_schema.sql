-- =============================================================================
-- FOCUS.TUBE — Supabase PostgreSQL Schema, RLS Policies & Server-Side Functions
-- Project: Electron Desktop Analytics, Gamification (XP & Streaks), Bag,
--          Global Leaderboard, and Protected Admin Panel
--
-- Safe to run in Supabase SQL Editor (idempotent where possible).
-- IMPORTANT: Public GitHub Pages visitors must never send data to these tables.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. USERS (Public-safe profile; never stores emails or passwords)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT 'FocusViewer'
    CHECK (char_length(trim(display_name)) BETWEEN 2 AND 32),
  total_xp bigint NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
  level integer NOT NULL DEFAULT 1 CHECK (level >= 1),
  current_streak integer NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  longest_streak integer NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
  last_qualifying_date date,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_total_xp ON public.users (total_xp DESC, id);
CREATE INDEX IF NOT EXISTS idx_users_current_streak ON public.users (current_streak DESC, longest_streak DESC);
CREATE INDEX IF NOT EXISTS idx_users_last_active ON public.users (last_active_at DESC);

-- Auto-create public.users row when a user registers via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_name text;
BEGIN
  v_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    'FocusViewer'
  );
  v_name := left(v_name, 32);
  IF char_length(v_name) < 2 THEN
    v_name := 'FocusViewer';
  END IF;

  INSERT INTO public.users (id, display_name)
  VALUES (NEW.id, v_name)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- Guard trigger preventing direct client edits to server-managed XP & streak fields
CREATE OR REPLACE FUNCTION public.protect_user_gamification_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated')
     AND current_setting('app.trusted_gamification_write', true) IS DISTINCT FROM 'on' THEN
    IF NEW.total_xp IS DISTINCT FROM OLD.total_xp
       OR NEW.level IS DISTINCT FROM OLD.level
       OR NEW.current_streak IS DISTINCT FROM OLD.current_streak
       OR NEW.longest_streak IS DISTINCT FROM OLD.longest_streak
       OR NEW.last_qualifying_date IS DISTINCT FROM OLD.last_qualifying_date
       OR NEW.first_seen_at IS DISTINCT FROM OLD.first_seen_at THEN
      RAISE EXCEPTION 'Direct modification of XP, level, or streak fields is forbidden'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_user_gamification_columns ON public.users;
CREATE TRIGGER trg_protect_user_gamification_columns
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_gamification_columns();

-- -----------------------------------------------------------------------------
-- 2. ADMIN ROLES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'super_admin')),
  granted_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

-- -----------------------------------------------------------------------------
-- 3. APP VERSIONS & BACKEND-CONFIGURABLE GAMIFICATION RULES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_versions (
  version text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('win32', 'darwin', 'all')),
  is_latest boolean NOT NULL DEFAULT false,
  min_supported_version text,
  release_notes text,
  released_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (version, platform)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_app_versions_single_latest_per_platform
  ON public.app_versions (platform)
  WHERE is_latest = true;

CREATE TABLE IF NOT EXISTS public.gamification_config (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  xp_per_chunk integer NOT NULL DEFAULT 10 CHECK (xp_per_chunk > 0),
  chunk_seconds integer NOT NULL DEFAULT 120 CHECK (chunk_seconds >= 30),
  daily_qualifying_seconds integer NOT NULL DEFAULT 120 CHECK (daily_qualifying_seconds >= 30),
  max_daily_xp integer NOT NULL DEFAULT 2400 CHECK (max_daily_xp >= xp_per_chunk),
  streak_timezone text NOT NULL DEFAULT 'UTC',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.gamification_config (
  id, xp_per_chunk, chunk_seconds, daily_qualifying_seconds, max_daily_xp, streak_timezone
)
VALUES (1, 10, 120, 120, 2400, 'UTC')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.app_versions (version, platform, is_latest, release_notes)
VALUES ('1.0.0', 'all', true, 'Initial FOCUS.TUBE desktop release target')
ON CONFLICT (version, platform) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. INSTALLATIONS / DEVICES & VERSION HISTORY (Electron Desktop Only)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.installations (
  install_id uuid PRIMARY KEY,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  os_platform text NOT NULL CHECK (os_platform IN ('win32', 'darwin')),
  os_arch text,
  current_version text NOT NULL,
  analytics_consent boolean NOT NULL DEFAULT true,
  first_installed_at timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_installations_platform_version
  ON public.installations (os_platform, current_version);
CREATE INDEX IF NOT EXISTS idx_installations_last_active
  ON public.installations (last_active_at DESC);
CREATE INDEX IF NOT EXISTS idx_installations_user_id
  ON public.installations (user_id);

CREATE TABLE IF NOT EXISTS public.installation_version_history (
  id bigserial PRIMARY KEY,
  install_id uuid NOT NULL REFERENCES public.installations(install_id) ON DELETE CASCADE,
  app_version text NOT NULL,
  os_platform text NOT NULL CHECK (os_platform IN ('win32', 'darwin')),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (install_id, app_version)
);

-- -----------------------------------------------------------------------------
-- 5. ACTIVITY SESSIONS (Genuine watching / engaged desktop activity only)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_token text NOT NULL UNIQUE,
  install_id uuid NOT NULL REFERENCES public.installations(install_id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  app_version text NOT NULL,
  os_platform text NOT NULL CHECK (os_platform IN ('win32', 'darwin')),
  eligible_seconds integer NOT NULL DEFAULT 0 CHECK (eligible_seconds >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  last_heartbeat_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_activity_sessions_last_heartbeat
  ON public.activity_sessions (last_heartbeat_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_sessions_user_active
  ON public.activity_sessions (user_id, last_heartbeat_at DESC)
  WHERE eligible_seconds > 0;
CREATE INDEX IF NOT EXISTS idx_activity_sessions_install_active
  ON public.activity_sessions (install_id, last_heartbeat_at DESC)
  WHERE eligible_seconds > 0;

-- -----------------------------------------------------------------------------
-- 6. XP TRANSACTIONS (Verifiable, idempotent ledger)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.xp_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  install_id uuid REFERENCES public.installations(install_id) ON DELETE SET NULL,
  session_id uuid REFERENCES public.activity_sessions(id) ON DELETE SET NULL,
  video_id text CHECK (video_id IS NULL OR video_id ~ '^[A-Za-z0-9_-]{11}$'),
  eligible_seconds integer NOT NULL CHECK (eligible_seconds > 0),
  xp_awarded integer NOT NULL CHECK (xp_awarded > 0),
  reason text NOT NULL DEFAULT 'eligible_watch_chunk',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_xp_transactions_user_created
  ON public.xp_transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_xp_transactions_created
  ON public.xp_transactions (created_at DESC);

-- -----------------------------------------------------------------------------
-- 7. DAILY STREAK RECORDS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.streak_records (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  streak_date date NOT NULL,
  qualifying_seconds integer NOT NULL CHECK (qualifying_seconds > 0),
  streak_value integer NOT NULL CHECK (streak_value >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, streak_date)
);

CREATE INDEX IF NOT EXISTS idx_streak_records_user_date
  ON public.streak_records (user_id, streak_date DESC);

-- -----------------------------------------------------------------------------
-- 8. SAVED VIDEOS — "Bag" (Separate from Next Play queue & Playlist Mode)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.saved_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  video_id text NOT NULL CHECK (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  canonical_url text NOT NULL CHECK (canonical_url ~ '^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$'),
  title text,
  thumbnail_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, video_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_videos_user_created
  ON public.saved_videos (user_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY (RLS) POLICIES
-- -----------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gamification_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installation_version_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.streak_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_videos ENABLE ROW LEVEL SECURITY;

-- Users: self read & self display_name update only (XP/streak blocked by trigger)
DROP POLICY IF EXISTS "users_select_own" ON public.users;
CREATE POLICY "users_select_own" ON public.users
  FOR SELECT TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "users_update_own_profile" ON public.users;
CREATE POLICY "users_update_own_profile" ON public.users
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Admin roles: self check only (writes via SQL Editor / service_role only)
DROP POLICY IF EXISTS "admin_roles_select_own" ON public.admin_roles;
CREATE POLICY "admin_roles_select_own" ON public.admin_roles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- App versions & gamification config: read-only to authenticated clients, admin writes
DROP POLICY IF EXISTS "app_versions_read_all" ON public.app_versions;
CREATE POLICY "app_versions_read_all" ON public.app_versions
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "app_versions_admin_write" ON public.app_versions;
CREATE POLICY "app_versions_admin_write" ON public.app_versions
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_roles ar WHERE ar.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_roles ar WHERE ar.user_id = auth.uid()));

DROP POLICY IF EXISTS "gamification_config_read_auth" ON public.gamification_config;
CREATE POLICY "gamification_config_read_auth" ON public.gamification_config
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "gamification_config_admin_update" ON public.gamification_config;
CREATE POLICY "gamification_config_admin_update" ON public.gamification_config
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_roles ar WHERE ar.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_roles ar WHERE ar.user_id = auth.uid()));

-- XP transactions & streak records: users read own history only; zero direct writes
DROP POLICY IF EXISTS "xp_transactions_select_own" ON public.xp_transactions;
CREATE POLICY "xp_transactions_select_own" ON public.xp_transactions
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "streak_records_select_own" ON public.streak_records;
CREATE POLICY "streak_records_select_own" ON public.streak_records
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Bag (saved_videos): full owner CRUD strictly scoped to auth.uid()
DROP POLICY IF EXISTS "saved_videos_select_own" ON public.saved_videos;
CREATE POLICY "saved_videos_select_own" ON public.saved_videos
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "saved_videos_insert_own" ON public.saved_videos;
CREATE POLICY "saved_videos_insert_own" ON public.saved_videos
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "saved_videos_update_own" ON public.saved_videos;
CREATE POLICY "saved_videos_update_own" ON public.saved_videos
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "saved_videos_delete_own" ON public.saved_videos;
CREATE POLICY "saved_videos_delete_own" ON public.saved_videos
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Installations, version history, and activity_sessions have NO client policies:
-- all access is mediated through security-definer RPCs / Edge Functions.

-- -----------------------------------------------------------------------------
-- 10. TRUSTED SERVER-SIDE RPC FUNCTIONS
-- -----------------------------------------------------------------------------

-- Check if current authenticated caller is an admin
CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_roles WHERE user_id = auth.uid()
  );
$$;

-- Desktop-only installation & genuine watching session heartbeat
CREATE OR REPLACE FUNCTION public.record_desktop_heartbeat(
  p_install_id uuid,
  p_os_platform text,
  p_os_arch text,
  p_app_version text,
  p_session_token text,
  p_added_eligible_seconds integer DEFAULT 0,
  p_analytics_consent boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_safe_seconds integer;
  v_session_id uuid;
BEGIN
  IF p_install_id IS NULL OR p_os_platform NOT IN ('win32', 'darwin') THEN
    RAISE EXCEPTION 'Invalid desktop installation payload' USING ERRCODE = '22023';
  END IF;

  IF p_app_version IS NULL OR char_length(trim(p_app_version)) = 0 THEN
    RAISE EXCEPTION 'Missing app version' USING ERRCODE = '22023';
  END IF;

  v_safe_seconds := LEAST(GREATEST(COALESCE(p_added_eligible_seconds, 0), 0), 600);

  INSERT INTO public.installations (
    install_id, user_id, os_platform, os_arch, current_version, analytics_consent, last_active_at
  )
  VALUES (
    p_install_id,
    v_uid,
    p_os_platform,
    NULLIF(left(trim(COALESCE(p_os_arch, '')), 32), ''),
    left(trim(p_app_version), 32),
    COALESCE(p_analytics_consent, true),
    now()
  )
  ON CONFLICT (install_id) DO UPDATE SET
    user_id = COALESCE(EXCLUDED.user_id, public.installations.user_id),
    os_arch = COALESCE(EXCLUDED.os_arch, public.installations.os_arch),
    current_version = EXCLUDED.current_version,
    analytics_consent = EXCLUDED.analytics_consent,
    last_active_at = now();

  INSERT INTO public.installation_version_history (
    install_id, app_version, os_platform, first_seen_at, last_seen_at
  )
  VALUES (
    p_install_id, left(trim(p_app_version), 32), p_os_platform, now(), now()
  )
  ON CONFLICT (install_id, app_version) DO UPDATE SET
    last_seen_at = now();

  IF v_uid IS NOT NULL AND v_safe_seconds > 0 THEN
    UPDATE public.users
       SET last_active_at = now()
     WHERE id = v_uid;
  END IF;

  IF p_session_token IS NOT NULL AND char_length(trim(p_session_token)) >= 8 THEN
    INSERT INTO public.activity_sessions (
      session_token, install_id, user_id, app_version, os_platform, eligible_seconds, last_heartbeat_at
    )
    VALUES (
      left(trim(p_session_token), 128),
      p_install_id,
      v_uid,
      left(trim(p_app_version), 32),
      p_os_platform,
      v_safe_seconds,
      now()
    )
    ON CONFLICT (session_token) DO UPDATE SET
      user_id = COALESCE(EXCLUDED.user_id, public.activity_sessions.user_id),
      eligible_seconds = public.activity_sessions.eligible_seconds + v_safe_seconds,
      last_heartbeat_at = now()
    RETURNING id INTO v_session_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'session_id', v_session_id
  );
END;
$$;

-- Server-validated XP & daily streak engine (prevents client clock tampering & replay)
CREATE OR REPLACE FUNCTION public.award_watching_xp(
  p_install_id uuid,
  p_os_platform text,
  p_app_version text,
  p_session_token text,
  p_video_id text,
  p_eligible_seconds integer,
  p_idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cfg public.gamification_config%ROWTYPE;
  v_user public.users%ROWTYPE;
  v_session_id uuid;
  v_tx_id uuid;
  v_xp_to_award integer;
  v_daily_xp_so_far bigint;
  v_server_day date;
  v_new_total_xp bigint;
  v_new_level integer;
  v_new_streak integer;
  v_new_longest integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to earn XP' USING ERRCODE = '42501';
  END IF;

  IF p_idempotency_key IS NULL OR char_length(trim(p_idempotency_key)) < 8 THEN
    RAISE EXCEPTION 'Valid idempotency key required' USING ERRCODE = '22023';
  END IF;

  IF p_video_id IS NOT NULL AND p_video_id !~ '^[A-Za-z0-9_-]{11}$' THEN
    RAISE EXCEPTION 'Invalid YouTube video ID format' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_cfg FROM public.gamification_config WHERE id = 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Gamification config missing';
  END IF;

  IF p_eligible_seconds IS NULL OR p_eligible_seconds < v_cfg.chunk_seconds OR p_eligible_seconds > 600 THEN
    RAISE EXCEPTION 'Eligible watch duration out of allowed chunk bounds' USING ERRCODE = '22023';
  END IF;

  -- Server-side canonical calendar date prevents local clock tampering
  v_server_day := (now() AT TIME ZONE v_cfg.streak_timezone)::date;

  -- Ensure installation & genuine activity session are recorded
  PERFORM public.record_desktop_heartbeat(
    p_install_id,
    p_os_platform,
    NULL,
    p_app_version,
    p_session_token,
    p_eligible_seconds,
    true
  );

  SELECT id INTO v_session_id
    FROM public.activity_sessions
   WHERE session_token = left(trim(p_session_token), 128);

  -- Lock user profile row to prevent race conditions across concurrent tabs/requests
  SELECT * INTO v_user
    FROM public.users
   WHERE id = v_uid
   FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.users (id) VALUES (v_uid) RETURNING * INTO v_user;
  END IF;

  -- Idempotency check before computing daily cap or mutating user totals
  SELECT id INTO v_tx_id
    FROM public.xp_transactions
   WHERE idempotency_key = left(trim(p_idempotency_key), 128);

  IF FOUND THEN
    RETURN jsonb_build_object(
      'awarded', false,
      'duplicate', true,
      'xp_awarded', 0,
      'total_xp', v_user.total_xp,
      'level', v_user.level,
      'current_streak', v_user.current_streak,
      'longest_streak', v_user.longest_streak
    );
  END IF;

  -- Enforce daily server XP cap
  SELECT COALESCE(SUM(xp_awarded), 0) INTO v_daily_xp_so_far
    FROM public.xp_transactions
   WHERE user_id = v_uid
     AND (created_at AT TIME ZONE v_cfg.streak_timezone)::date = v_server_day;

  v_xp_to_award := (p_eligible_seconds / v_cfg.chunk_seconds) * v_cfg.xp_per_chunk;
  v_xp_to_award := LEAST(v_xp_to_award, GREATEST(0, v_cfg.max_daily_xp - v_daily_xp_so_far::integer));

  IF v_xp_to_award <= 0 THEN
    RETURN jsonb_build_object(
      'awarded', false,
      'duplicate', false,
      'daily_cap_reached', true,
      'xp_awarded', 0,
      'total_xp', v_user.total_xp,
      'level', v_user.level,
      'current_streak', v_user.current_streak,
      'longest_streak', v_user.longest_streak
    );
  END IF;

  INSERT INTO public.xp_transactions (
    idempotency_key, user_id, install_id, session_id, video_id, eligible_seconds, xp_awarded
  )
  VALUES (
    left(trim(p_idempotency_key), 128),
    v_uid,
    p_install_id,
    v_session_id,
    p_video_id,
    p_eligible_seconds,
    v_xp_to_award
  )
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING id INTO v_tx_id;

  IF v_tx_id IS NULL THEN
    RETURN jsonb_build_object(
      'awarded', false,
      'duplicate', true,
      'xp_awarded', 0,
      'total_xp', v_user.total_xp,
      'level', v_user.level,
      'current_streak', v_user.current_streak,
      'longest_streak', v_user.longest_streak
    );
  END IF;

  v_new_total_xp := v_user.total_xp + v_xp_to_award;
  v_new_level := GREATEST(1, (v_new_total_xp / 100)::integer + 1);

  -- Evaluate streak strictly against server date
  IF v_user.last_qualifying_date = v_server_day THEN
    v_new_streak := GREATEST(1, v_user.current_streak);
  ELSIF v_user.last_qualifying_date = (v_server_day - 1) THEN
    v_new_streak := v_user.current_streak + 1;
  ELSE
    v_new_streak := 1;
  END IF;

  v_new_longest := GREATEST(v_user.longest_streak, v_new_streak);

  INSERT INTO public.streak_records (user_id, streak_date, qualifying_seconds, streak_value)
  VALUES (v_uid, v_server_day, p_eligible_seconds, v_new_streak)
  ON CONFLICT (user_id, streak_date) DO UPDATE SET
    qualifying_seconds = public.streak_records.qualifying_seconds + EXCLUDED.qualifying_seconds;

  PERFORM set_config('app.trusted_gamification_write', 'on', true);

  UPDATE public.users
     SET total_xp = v_new_total_xp,
         level = v_new_level,
         current_streak = v_new_streak,
         longest_streak = v_new_longest,
         last_qualifying_date = v_server_day,
         last_active_at = now()
   WHERE id = v_uid;

  RETURN jsonb_build_object(
    'awarded', true,
    'duplicate', false,
    'transaction_id', v_tx_id,
    'xp_awarded', v_xp_to_award,
    'total_xp', v_new_total_xp,
    'level', v_new_level,
    'current_streak', v_new_streak,
    'longest_streak', v_new_longest,
    'qualifying_date', v_server_day
  );
END;
$$;

-- Public-safe Global Leaderboard query (paginated, zero emails or private IDs exposed)
CREATE OR REPLACE FUNCTION public.get_leaderboard(
  p_board text DEFAULT 'all_time_xp',
  p_limit integer DEFAULT 25,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  rank bigint,
  display_name text,
  total_xp bigint,
  weekly_xp bigint,
  current_streak integer,
  longest_streak integer,
  level integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_safe_limit integer := LEAST(GREATEST(COALESCE(p_limit, 25), 1), 50);
  v_safe_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_today date := (now() AT TIME ZONE 'UTC')::date;
BEGIN
  IF p_board = 'weekly_xp' THEN
    RETURN QUERY
    WITH weekly AS (
      SELECT xt.user_id, SUM(xt.xp_awarded)::bigint AS wk_xp
        FROM public.xp_transactions xt
       WHERE xt.created_at >= (now() - interval '7 days')
       GROUP BY xt.user_id
    )
    SELECT
      ROW_NUMBER() OVER (ORDER BY COALESCE(w.wk_xp, 0) DESC, u.total_xp DESC, u.id)::bigint AS rank,
      u.display_name,
      u.total_xp,
      COALESCE(w.wk_xp, 0)::bigint AS weekly_xp,
      CASE
        WHEN u.last_qualifying_date IN (v_today, v_today - 1) THEN u.current_streak
        ELSE 0
      END AS current_streak,
      u.longest_streak,
      u.level
    FROM public.users u
    JOIN weekly w ON w.user_id = u.id
    ORDER BY rank
    LIMIT v_safe_limit OFFSET v_safe_offset;
  ELSIF p_board = 'top_streak' THEN
    RETURN QUERY
    SELECT
      ROW_NUMBER() OVER (
        ORDER BY
          CASE WHEN u.last_qualifying_date IN (v_today, v_today - 1) THEN u.current_streak ELSE 0 END DESC,
          u.longest_streak DESC,
          u.total_xp DESC,
          u.id
      )::bigint AS rank,
      u.display_name,
      u.total_xp,
      0::bigint AS weekly_xp,
      CASE
        WHEN u.last_qualifying_date IN (v_today, v_today - 1) THEN u.current_streak
        ELSE 0
      END AS current_streak,
      u.longest_streak,
      u.level
    FROM public.users u
    ORDER BY rank
    LIMIT v_safe_limit OFFSET v_safe_offset;
  ELSE
    RETURN QUERY
    SELECT
      ROW_NUMBER() OVER (ORDER BY u.total_xp DESC, u.longest_streak DESC, u.id)::bigint AS rank,
      u.display_name,
      u.total_xp,
      0::bigint AS weekly_xp,
      CASE
        WHEN u.last_qualifying_date IN (v_today, v_today - 1) THEN u.current_streak
        ELSE 0
      END AS current_streak,
      u.longest_streak,
      u.level
    FROM public.users u
    ORDER BY rank
    LIMIT v_safe_limit OFFSET v_safe_offset;
  END IF;
END;
$$;

-- Protected Admin Dashboard Statistics (verified against admin_roles on backend)
CREATE OR REPLACE FUNCTION public.get_admin_dashboard()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_latest_win text;
  v_latest_mac text;
  v_latest_all text;
  v_stats jsonb;
  v_versions jsonb;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT version INTO v_latest_win FROM public.app_versions WHERE platform = 'win32' AND is_latest = true LIMIT 1;
  SELECT version INTO v_latest_mac FROM public.app_versions WHERE platform = 'darwin' AND is_latest = true LIMIT 1;
  SELECT version INTO v_latest_all FROM public.app_versions WHERE platform = 'all' AND is_latest = true LIMIT 1;

  SELECT jsonb_build_object(
    'total_users', (SELECT COUNT(*) FROM public.users),
    'total_installations', (SELECT COUNT(*) FROM public.installations),
    'active_today', (
      SELECT COUNT(DISTINCT install_id)
      FROM public.activity_sessions
      WHERE eligible_seconds > 0 AND last_heartbeat_at >= date_trunc('day', now())
    ),
    'active_7d', (
      SELECT COUNT(DISTINCT install_id)
      FROM public.activity_sessions
      WHERE eligible_seconds > 0 AND last_heartbeat_at >= now() - interval '7 days'
    ),
    'active_30d', (
      SELECT COUNT(DISTINCT install_id)
      FROM public.activity_sessions
      WHERE eligible_seconds > 0 AND last_heartbeat_at >= now() - interval '30 days'
    ),
    'latest_version_users', (
      SELECT COUNT(*)
      FROM public.installations i
      WHERE i.current_version = COALESCE(
        CASE WHEN i.os_platform = 'win32' THEN v_latest_win ELSE v_latest_mac END,
        v_latest_all
      )
    ),
    'outdated_version_users', (
      SELECT COUNT(*)
      FROM public.installations i
      WHERE i.current_version <> COALESCE(
        CASE WHEN i.os_platform = 'win32' THEN v_latest_win ELSE v_latest_mac END,
        v_latest_all,
        i.current_version
      )
    ),
    'total_xp_awarded', (SELECT COALESCE(SUM(xp_awarded), 0) FROM public.xp_transactions),
    'total_saved_videos', (SELECT COUNT(*) FROM public.saved_videos)
  ) INTO v_stats;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'version', t.current_version,
        'platform', t.os_platform,
        'users', t.install_count,
        'is_latest', t.is_latest
      )
      ORDER BY t.is_latest DESC, t.install_count DESC
    ),
    '[]'::jsonb
  )
  INTO v_versions
  FROM (
    SELECT
      i.current_version,
      i.os_platform,
      COUNT(*)::bigint AS install_count,
      (
        i.current_version = COALESCE(
          CASE WHEN i.os_platform = 'win32' THEN v_latest_win ELSE v_latest_mac END,
          v_latest_all
        )
      ) AS is_latest
    FROM public.installations i
    GROUP BY i.current_version, i.os_platform
  ) t;

  RETURN jsonb_build_object(
    'stats', v_stats,
    'version_distribution', v_versions
  );
END;
$$;

-- Protected Admin User & Installation Management Query (filtered & paginated)
CREATE OR REPLACE FUNCTION public.get_admin_users(
  p_platform text DEFAULT NULL,
  p_app_version text DEFAULT NULL,
  p_only_outdated boolean DEFAULT false,
  p_active_since timestamptz DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  identifier text,
  display_name text,
  platform text,
  installed_version text,
  is_outdated boolean,
  first_seen timestamptz,
  last_active timestamptz,
  total_xp bigint,
  current_streak integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_safe_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
  v_safe_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_latest_win text;
  v_latest_mac text;
  v_latest_all text;
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT version INTO v_latest_win FROM public.app_versions WHERE platform = 'win32' AND is_latest = true LIMIT 1;
  SELECT version INTO v_latest_mac FROM public.app_versions WHERE platform = 'darwin' AND is_latest = true LIMIT 1;
  SELECT version INTO v_latest_all FROM public.app_versions WHERE platform = 'all' AND is_latest = true LIMIT 1;

  RETURN QUERY
  SELECT
    left(i.install_id::text, 8) AS identifier,
    COALESCE(u.display_name, 'Guest Install') AS display_name,
    i.os_platform AS platform,
    i.current_version AS installed_version,
    (
      i.current_version <> COALESCE(
        CASE WHEN i.os_platform = 'win32' THEN v_latest_win ELSE v_latest_mac END,
        v_latest_all,
        i.current_version
      )
    ) AS is_outdated,
    i.first_installed_at AS first_seen,
    i.last_active_at AS last_active,
    COALESCE(u.total_xp, 0)::bigint AS total_xp,
    COALESCE(u.current_streak, 0)::integer AS current_streak
  FROM public.installations i
  LEFT JOIN public.users u ON u.id = i.user_id
  WHERE (p_platform IS NULL OR i.os_platform = p_platform)
    AND (p_app_version IS NULL OR i.current_version = p_app_version)
    AND (p_active_since IS NULL OR i.last_active_at >= p_active_since)
    AND (
      NOT COALESCE(p_only_outdated, false)
      OR i.current_version <> COALESCE(
        CASE WHEN i.os_platform = 'win32' THEN v_latest_win ELSE v_latest_mac END,
        v_latest_all,
        i.current_version
      )
    )
  ORDER BY i.last_active_at DESC
  LIMIT v_safe_limit OFFSET v_safe_offset;
END;
$$;

-- Restrict execute permissions explicitly
REVOKE ALL ON FUNCTION public.is_current_user_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_desktop_heartbeat(uuid, text, text, text, text, integer, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.award_watching_xp(uuid, text, text, text, text, integer, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_leaderboard(text, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_admin_dashboard() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_admin_users(text, text, boolean, timestamptz, integer, integer) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_desktop_heartbeat(uuid, text, text, text, text, integer, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_watching_xp(uuid, text, text, text, text, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_leaderboard(text, integer, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_users(text, text, boolean, timestamptz, integer, integer) TO authenticated;
