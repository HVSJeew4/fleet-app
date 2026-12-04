import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';

import { publicEnv } from '@/lib/env';
import type { Database } from '@/lib/database.types';

/**
 * Server Supabase client, bound to the caller's session cookies.
 *
 * Change 001-foundation-auth-shell / T14.
 * ARCHITECTURE 6.1: "Sessions use secure HTTP-only cookies via @supabase/ssr."
 *
 * Reads through this client run as the signed-in user, so RLS applies. This is
 * the client almost everything should use.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component, where cookies are read-only.
            // The middleware refreshes the session instead, so this is safe
            // to swallow -- but only because the middleware exists.
          }
        },
      },
    },
  );
}
