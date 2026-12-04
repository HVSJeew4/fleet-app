import { createBrowserClient } from '@supabase/ssr';

import { publicEnv } from '@/lib/env';
import type { Database } from '@/lib/database.types';

/**
 * Browser Supabase client. Anon key only.
 *
 * Change 001-foundation-auth-shell / T14.
 *
 * Everything this client can do is bounded by the RLS policies in
 * supabase/migrations/0007_rls.sql. That is the point: the browser holding a
 * key is safe precisely because the key grants nothing the policies deny.
 */
export function createClient() {
  return createBrowserClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}
