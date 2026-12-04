'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import type { Route } from 'next';
import { z } from 'zod';

import { createClient } from '@/lib/supabase/server';
import { strings } from '@/lib/strings';
import { homeForRole, LOGIN_PATH } from '@/lib/auth';

/**
 * Sign in and sign out.
 *
 * Change 001-foundation-auth-shell / T15. Spec FR-32, FR-36, FR-37.
 *
 * CLAUDE.md rule 5: "Writes go through server actions; validate with Zod on the
 * server." The browser's `required` attribute is a convenience for the person
 * typing; this is the check that counts.
 *
 * There is no sign-up action. ARCHITECTURE 6.1: "There is no public sign-up:
 * only Owner and Fleet Manager create users." That screen is change 007.
 */

const signInSchema = z.object({
  email: z
    .string()
    .min(1, strings.auth.emailRequired)
    .email(strings.auth.emailInvalid),
  password: z.string().min(1, strings.auth.passwordRequired),
  next: z.string().optional(),
});

export interface SignInState {
  error?: string;
  /** Field-level messages, keyed by field name. */
  fieldErrors?: Partial<Record<'email' | 'password', string>>;
}

/**
 * Only same-origin paths, so `?next=` cannot become an open redirect.
 *
 * The cast is unavoidable and deliberate: `next` arrives from the query string
 * at runtime, and no static route type can describe a value the compiler has
 * never seen. The checks below are the real validation — a path that is not
 * site-relative is rejected rather than coerced. If it does not match a route,
 * the user lands on a 404 inside the app, which is the worst case here.
 */
function safeNext(next: string | undefined): Route | null {
  if (next === undefined || next === '') return null;
  if (!next.startsWith('/')) return null;
  // `//evil.example` is protocol-relative and would leave the site.
  if (next.startsWith('//')) return null;
  // Likewise a backslash after the slash, which some browsers normalise to a host.
  if (next.startsWith('/\\')) return null;
  return next as Route;
}

export async function signIn(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const parsed = signInSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
    next: formData.get('next') ?? undefined,
  });

  if (!parsed.success) {
    const flattened = z.flattenError(parsed.error);
    return {
      fieldErrors: {
        email: flattened.fieldErrors.email?.[0],
        password: flattened.fieldErrors.password?.[0],
      },
    };
  }

  const { email, password, next } = parsed.data;
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error !== null || data.user === null) {
    // One message for both "no such account" and "wrong password": saying
    // which would confirm to a stranger that an address is registered.
    return { error: strings.auth.invalidCredentials };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', data.user.id)
    .maybeSingle();

  // Spec EC-12: authenticated but not set up.
  if (profile === null || profile === undefined) {
    await supabase.auth.signOut();
    return { error: strings.auth.noProfile };
  }

  // Spec FR-37: a deactivated user is signed out and told why.
  if (!profile.is_active) {
    await supabase.auth.signOut();
    return { error: strings.auth.accountInactive };
  }

  revalidatePath('/', 'layout');
  redirect(safeNext(next) ?? homeForRole(profile.role));
}

export async function signOut(): Promise<never> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
  redirect(LOGIN_PATH);
}
