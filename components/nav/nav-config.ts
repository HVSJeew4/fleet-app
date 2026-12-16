import type { Route } from 'next';

import type { UserRole } from '@/lib/db';
import { strings } from '@/lib/strings';

/**
 * Console navigation.
 *
 * Change 001-foundation-auth-shell / T16. Spec FR-38, FR-39.
 *
 * Screens from ARCHITECTURE 9.2, in the order the Fleet Manager works through
 * them. `built: false` renders the item disabled with a "coming in a later
 * change" note (FR-38) — visible so the client can see the shape of the system
 * at the demo, but plainly not clickable.
 *
 * `roles` controls whether the item is RENDERED AT ALL, not whether it is
 * greyed out (FR-39): an editor should not learn that user management exists.
 * This is presentation only — RLS is the boundary (ARCHITECTURE 6.3).
 */

interface NavItemBase {
  label: string;
  /** Lucide icon name, resolved in the sidebar. */
  icon: string;
  roles: readonly UserRole[];
}

/**
 * A discriminated union, not a `built: boolean` on one shape.
 *
 * A built item's href is a `Route`, so `typedRoutes` checks it against the real
 * route tree; an unbuilt one is a plain string, because its page does not exist
 * yet and no typed route could name it. The compiler then guarantees that only
 * a built item can reach `<Link>` — which is the invariant the sidebar relies
 * on, rather than a convention someone has to remember.
 */
export type NavItem =
  | (NavItemBase & { built: true; href: Route })
  | (NavItemBase & { built: false; href: string });

const CONSOLE: readonly UserRole[] = ['owner', 'fleet_manager', 'editor'];
const MANAGERS: readonly UserRole[] = ['owner', 'fleet_manager'];

export const NAV_ITEMS: readonly NavItem[] = [
  {
    href: '/app/dashboard',
    label: strings.nav.dashboard,
    icon: 'LayoutDashboard',
    roles: CONSOLE,
    built: true,
  },
  {
    href: '/app/vehicles' satisfies Route,
    label: strings.nav.vehicles,
    icon: 'Truck',
    roles: CONSOLE,
    built: true,
  },
  {
    href: '/app/maintenance',
    label: strings.nav.maintenance,
    icon: 'Wrench',
    roles: CONSOLE,
    built: true, // change 004; flag fixed in 008
  },
  {
    href: '/app/issues',
    label: strings.nav.issues,
    icon: 'TriangleAlert',
    roles: CONSOLE,
    built: true, // change 006
  },
  {
    // Change 010 (design D8): trips and fuel are read in the 009 Trips report.
    href: '/app/reports/trips' as Route,
    label: strings.nav.trips,
    icon: 'Route',
    roles: CONSOLE,
    built: true,
  },
  {
    href: '/app/alerts',
    label: strings.nav.alerts,
    icon: 'Bell',
    roles: CONSOLE,
    built: true, // change 007
  },
  {
    href: '/app/parts',
    label: strings.nav.parts,
    icon: 'Package',
    roles: CONSOLE,
    built: true, // change 003; flag fixed in 008
  },
  {
    href: '/app/reports',
    label: strings.nav.reports,
    icon: 'ChartColumn',
    roles: CONSOLE,
    built: true, // change 008
  },
  {
    // FR-39: an editor never sees this. BRD 6: "no user management or deletion".
    href: '/app/users',
    label: strings.nav.users,
    icon: 'Users',
    roles: MANAGERS,
    built: true, // change 010
  },
  {
    href: '/app/settings',
    label: strings.nav.settings,
    icon: 'Settings',
    roles: MANAGERS,
    built: true, // change 007
  },
  {
    href: '/app/import',
    label: strings.nav.import,
    icon: 'Upload',
    roles: MANAGERS,
    built: true, // change 010
  },
] as const;

export function navItemsForRole(role: UserRole): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}
