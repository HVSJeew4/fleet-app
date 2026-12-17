import 'server-only';

import { redirect } from 'next/navigation';
import type { Route } from 'next';

import { createClient } from '@/lib/supabase/server';
import type { ProfileRow, UserRole } from '@/lib/db';

/**
 * Session and role helpers.
 *
 * Change 001-foundation-auth-shell / T14, T15. Spec FR-34, FR-35, EC-12.
 */

/** Where each role lives. ARCHITECTURE 6.1. */
export const CONSOLE_ROLES: readonly UserRole[] = ['owner', 'fleet_manager', 'editor'];
// Typed as Route so `typedRoutes` validates them against the real route tree
// at build time. A renamed page becomes a compile error here rather than a
// redirect to a 404 discovered by whoever is demoing it.
export const CONSOLE_HOME = '/app/dashboard' satisfies Route;
export const DRIVER_HOME = '/driver' satisfies Route;
export const LOGIN_PATH = '/login' satisfies Route;

export function homeForRole(role: UserRole): Route {
  return role === 'driver' ? DRIVER_HOME : CONSOLE_HOME;
}

export interface SessionUser {
  id: string;
  email: string;
  profile: ProfileRow;
}

/**
 * The signed-in user with their profile, or null.
 *
 * Returns null — rather than throwing — when the auth user has no profile row
 * or the profile is deactivated. Spec EC-12: "an auth user with no profile must
 * not reach either shell". Both cases are "not signed in" as far as every
 * caller is concerned, and RLS would deny them anyway (`auth_is_active()`
 * defaults to false).
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user === null) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (profile === null || profile === undefined) return null;
  if (!profile.is_active) return null;

  return { id: user.id, email: user.email ?? profile.email, profile };
}

/**
 * Require a session, redirecting to login if there is none.
 */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (user === null) redirect(LOGIN_PATH);
  return user;
}

/**
 * Require one of `roles`.
 *
 * Spec FR-35: a user in the wrong area is sent to their own, not shown a 403.
 * A driver who taps a console link has made a navigation mistake, not an
 * attack; the useful response is to put them where they belong.
 *
 * This is a convenience, not the security boundary. RLS is the boundary
 * (ARCHITECTURE 6.3).
 */
export async function requireRole(roles: readonly UserRole[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!roles.includes(user.profile.role)) {
    redirect(homeForRole(user.profile.role));
  }
  return user;
}

/** Display name for a role. */
export function isConsoleRole(role: UserRole): boolean {
  return CONSOLE_ROLES.includes(role);
}

// ---------------------------------------------------------------------------
// Authorization for server actions (change 002 / T5, decision D9)
// ---------------------------------------------------------------------------

/**
 * A role check that failed. Carries no detail about what was attempted.
 */
export class NotPermittedError extends Error {
  constructor(message = 'You do not have permission to do that.') {
    super(message);
    this.name = 'NotPermittedError';
  }
}

/**
 * Require one of `roles`, throwing rather than redirecting.
 *
 * `requireRole` above is for pages: a driver who taps a console link has made
 * a navigation mistake, and the useful answer is to send them home. A server
 * action is a different thing entirely. It is a public POST endpoint that
 * `proxy.ts` route matching does not cover, and `redirect()` inside one tells
 * the browser to navigate — which from the caller's side is indistinguishable
 * from the write having succeeded. A refused write must look refused.
 *
 * Call this first in every action, before Zod and before any query, so a
 * caller without the role never reaches the parse. It is the second layer:
 * RLS is still the boundary (ARCHITECTURE 6.3), and this one exists so the
 * denial is explicit, early and testable.
 */
export async function authorizeRole(roles: readonly UserRole[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (user === null) throw new NotPermittedError('You are not signed in.');
  if (!roles.includes(user.profile.role)) throw new NotPermittedError();
  return user;
}

/** Who may write vehicles and documents. ARCHITECTURE 6.2, first matrix row. */
export const VEHICLE_WRITE_ROLES: readonly UserRole[] = ['owner', 'fleet_manager', 'editor'];

/**
 * Who may write parts and stock. ARCHITECTURE 6.2: "Parts and stock | Read |
 * Read, write | Read, write | None" -- the Owner reads only.
 * Change 003-parts-stock-ledger, NFR-1.
 */
export const PARTS_WRITE_ROLES: readonly UserRole[] = ['fleet_manager', 'editor'];

/**
 * Who may write maintenance records. ARCHITECTURE 6.2: "Maintenance records |
 * Read | Read, write, delete | Read, write | None" -- the Owner reads only.
 * Change 004-maintenance-records, NFR-1.
 */
export const MAINTENANCE_WRITE_ROLES: readonly UserRole[] = ['fleet_manager', 'editor'];

/** Only the Fleet Manager deletes a maintenance record (BRD: Editor "no deletion"). */
export const MAINTENANCE_DELETE_ROLES: readonly UserRole[] = ['fleet_manager'];

/**
 * Who may write trips, checks and refuels from the driver app. ARCHITECTURE
 * 6.2: "Trips, checks, refuels | ... | Create and update own open trip; read
 * own" -- only a driver creates them. Change 005-driver-trips-offline, FR-6 .. FR-8.
 */
export const DRIVER_WRITE_ROLES: readonly UserRole[] = ['driver'];

/**
 * Who may write issues from the console: change their status and log one on
 * a driver's behalf. ARCHITECTURE 6.2: "Issues | Read | Read, write | Read,
 * write | Create; read own" -- the Owner reads only, and a driver reports
 * through the driver app. Change 006-issue-reporting, design D8.
 */
export const ISSUE_WRITE_ROLES: readonly UserRole[] = ['fleet_manager', 'editor'];

/**
 * Who may write service rules and alert thresholds. ARCHITECTURE 6.2:
 * "Service rules and settings | Read | Read, write | Read | None" -- only the
 * Fleet Manager writes. Change 007-service-rules-alerts, design D9.
 */
export const RULE_WRITE_ROLES: readonly UserRole[] = ['fleet_manager'];

/** Who opens /app/settings: the Owner reads it, the Fleet Manager edits it. */
export const SETTINGS_READ_ROLES: readonly UserRole[] = ['owner', 'fleet_manager'];

/** Who acknowledges alerts. ARCHITECTURE 6.2: every console role. */
export const ALERT_ACK_ROLES: readonly UserRole[] = ['owner', 'fleet_manager', 'editor'];
