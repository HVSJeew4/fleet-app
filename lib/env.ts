import { z } from 'zod';

/**
 * Environment variables, validated once.
 *
 * Change 001-foundation-auth-shell / T14.
 *
 * A missing Supabase URL should fail at startup with a sentence that says so,
 * not at the first query with "fetch failed".
 *
 * The service-role key is deliberately NOT in the public schema and is read
 * only by lib/supabase/admin.ts (CLAUDE.md rule 6, NFR-02).
 */

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url('NEXT_PUBLIC_SUPABASE_URL must be a URL'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .min(1, 'NEXT_PUBLIC_SUPABASE_ANON_KEY is required'),
});

/**
 * Next.js inlines NEXT_PUBLIC_* at build time only where they are referenced
 * literally, so they cannot be read from a loop over process.env.
 */
export const publicEnv = publicSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
});
