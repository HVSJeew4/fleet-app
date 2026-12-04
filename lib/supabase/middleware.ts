import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

import { publicEnv } from '@/lib/env';
import type { Database } from '@/lib/database.types';

/**
 * Refresh the session on every request and hand back both the user and the
 * response carrying any rotated cookies.
 *
 * Change 001-foundation-auth-shell / T14.
 *
 * The response must be the one returned to the browser, or the refreshed
 * cookies are dropped and the user is silently signed out mid-session.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // getUser, not getSession: it revalidates the token with Supabase rather than
  // trusting a cookie the browser handed us.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { supabase, response, user };
}
