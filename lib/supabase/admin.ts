import 'server-only';

import { createClient as createSupabaseClient } from '@supabase/supabase-js';

import { publicEnv } from '@/lib/env';
import type { Database } from '@/lib/database.types';

/**
 * Service-role Supabase client. BYPASSES ROW LEVEL SECURITY.
 *
 * Change 001-foundation-auth-shell / T14.
 * CLAUDE.md rule 6: "Never expose the service role key to the client. Use it
 * only in server code." NFR-02, and acceptance criterion AC-11.
 *
 * `import 'server-only'` makes a client-component import a BUILD failure
 * rather than a runtime leak. That is the whole defence, so do not remove it.
 *
 * The only legitimate use in the POC is creating users: ARCHITECTURE 6.1 says
 * "there is no public sign-up: only Owner and Fleet Manager create users,
 * through a server action that uses the service role key on the server only."
 * A user cannot be created by a client that is subject to the policies the new
 * user does not yet satisfy.
 *
 * For anything else, use lib/supabase/server.ts -- which applies RLS, and is
 * therefore the safe default.
 */
export function createAdminClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (serviceRoleKey === undefined || serviceRoleKey === '') {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is not set. It is required for user management and must never be exposed to the browser.',
    );
  }

  return createSupabaseClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    serviceRoleKey,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    },
  );
}
