import { createClient } from '@supabase/supabase-js';
import { isElectron } from '../utils/platform';

const DEFAULT_SUPABASE_URL = 'https://yjprcnivypcbqtvqvfao.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlqcHJjbml2eXBjYnF0dnF2ZmFvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NzA2ODYsImV4cCI6MjExMjA0NjY4Nn0._glegyI1ZailkulFbve4_pXXPVd-8ZNWj5jc7iUg4pY';

let cachedClient = null;

/**
 * Returns the public-key Supabase client strictly inside the Electron desktop app.
 * Returns null in standard web browsers (including GitHub Pages) so website
 * visitors never hit Supabase or enter desktop analytics/auth.
 */
export function getSupabaseClient() {
  if (!isElectron()) {
    return null;
  }

  if (cachedClient) {
    return cachedClient;
  }

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'focustube_desktop_auth_v1',
    },
  });

  return cachedClient;
}
