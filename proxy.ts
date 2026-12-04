import { NextResponse, type NextRequest } from 'next/server';

import { updateSession } from '@/lib/supabase/middleware';
import type { UserRole } from '@/lib/database.types';

/**
 * Session refresh and role routing.
 *
 * Change 001-foundation-auth-shell / T15. Spec FR-34, FR-35, EC-14.
 *
 * ARCHITECTURE 6.1: "Next.js middleware redirects users by role: drivers to
 * /driver, everyone else to /app." Next 16 renamed the `middleware` file
 * convention to `proxy`; this is that same layer under its current name.
 *
 * The role is re-read on every request rather than cached in a cookie
 * (spec EC-14). It costs one indexed lookup and removes the class of bug where
 * a deactivated user keeps working until their tab is closed.
 *
 * This is routing, not security. A user who defeats it reaches a page whose
 * queries are still governed by RLS (ARCHITECTURE 6.3).
 */

const LOGIN_PATH = '/login';
const CONSOLE_HOME = '/app/dashboard';
const DRIVER_HOME = '/driver';

/** Paths reachable without a session. */
const PUBLIC_PATHS = new Set<string>([LOGIN_PATH, '/auth/callback']);

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname) || pathname.startsWith('/auth/');
}

function homeForRole(role: UserRole): string {
  return role === 'driver' ? DRIVER_HOME : CONSOLE_HOME;
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const { supabase, response, user } = await updateSession(request);

  // --- No session -------------------------------------------------------
  if (user === null) {
    if (isPublicPath(pathname)) return response;

    const url = request.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    // Keep where they were headed, so sign-in can return them there.
    if (pathname !== '/') {
      url.searchParams.set('next', pathname);
    }
    return NextResponse.redirect(url);
  }

  // --- Session, but is the profile real and active? ---------------------
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .maybeSingle();

  // Spec EC-12: an auth user with no profile row is not authorised. Signing
  // them out is kinder than a redirect loop between login and a 403.
  if (profile === null || profile === undefined || !profile.is_active) {
    await supabase.auth.signOut();
    const url = request.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    url.searchParams.set(
      'error',
      profile === null || profile === undefined ? 'no-profile' : 'inactive',
    );
    return NextResponse.redirect(url);
  }

  const role = profile.role;
  const home = homeForRole(role);

  // --- Signed in, on a public path or the root --------------------------
  if (isPublicPath(pathname) || pathname === '/') {
    const url = request.nextUrl.clone();
    url.pathname = home;
    url.search = '';
    return NextResponse.redirect(url);
  }

  // --- Signed in, in the wrong area -------------------------------------
  // Spec FR-35: redirect rather than 403.
  const wantsConsole = pathname.startsWith('/app');
  const wantsDriver = pathname.startsWith('/driver');

  if (wantsConsole && role === 'driver') {
    const url = request.nextUrl.clone();
    url.pathname = DRIVER_HOME;
    url.search = '';
    return NextResponse.redirect(url);
  }

  if (wantsDriver && role !== 'driver') {
    const url = request.nextUrl.clone();
    url.pathname = CONSOLE_HOME;
    url.search = '';
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  /**
   * Everything except static assets. The negative lookahead keeps the
   * middleware off the hot path for images and fonts, which have no session to
   * refresh and would otherwise pay for a Supabase round trip each.
   */
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2)$).*)',
  ],
};
