'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  ChartColumn,
  LayoutDashboard,
  Package,
  Route,
  Settings,
  TriangleAlert,
  Truck,
  Upload,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { strings } from '@/lib/strings';
import type { NavItem } from './nav-config';

/** A type predicate, so `filter` narrows the union and href stays a Route. */
const isBuilt = (item: NavItem): item is Extract<NavItem, { built: true }> =>
  item.built;

/**
 * Console sidebar.
 *
 * Change 001-foundation-auth-shell / T16. Spec FR-38, FR-41.
 *
 * ARCHITECTURE 9.1, console: "information-dense, with a left sidebar".
 *
 * On phones the sidebar is a bottom bar instead of a drawer. The console is a
 * laptop and tablet experience (BRD 6); a manager who opens it on a phone
 * wants to glance at something, and a bottom bar is reachable one-handed where
 * a hamburger in the top-left is not.
 */

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Truck,
  Wrench,
  TriangleAlert,
  Route,
  Bell,
  Package,
  ChartColumn,
  Users,
  Settings,
  Upload,
};

function NavLink({ item, isActive }: { item: NavItem; isActive: boolean }) {
  const Icon = ICONS[item.icon] ?? LayoutDashboard;

  const shared =
    'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors';

  // FR-38: unbuilt screens are visible but inert, so the demo shows the shape
  // of the system without pretending the screens exist.
  if (!item.built) {
    return (
      <span
        aria-disabled="true"
        title={strings.nav.comingSoon}
        className={cn(shared, 'cursor-not-allowed text-muted-foreground/60')}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{item.label}</span>
        <span className="ml-auto text-[10px] uppercase tracking-wide opacity-70">
          soon
        </span>
      </span>
    );
  }

  return (
    <Link
      href={item.href}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        shared,
        isActive
          ? 'bg-primary/10 font-medium text-primary'
          : 'text-foreground/80 hover:bg-accent hover:text-accent-foreground',
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

export function Sidebar({ items }: { items: readonly NavItem[] }) {
  const pathname = usePathname();

  const isActive = (href: string): boolean =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {/* Tablet and desktop: a real sidebar. */}
      <nav
        aria-label="Main"
        className="hidden w-60 shrink-0 flex-col gap-1 border-r border-border bg-card p-3 md:flex"
      >
        <div className="px-3 pb-4 pt-2">
          <p className="text-sm font-semibold tracking-tight">{strings.app.name}</p>
        </div>
        {items.map((item) => (
          <NavLink key={item.href} item={item} isActive={isActive(item.href)} />
        ))}
      </nav>

      {/* Phone: a bottom bar of the built screens only. A row of disabled
          items would be all a manager could see on a 375px screen. */}
      <nav
        aria-label="Main"
        // Scrolls sideways: since 008 a manager has eight built screens, wider than a 375px phone.
        className="fixed inset-x-0 bottom-0 z-20 flex justify-between overflow-x-auto border-t border-border bg-card px-2 py-1.5 md:hidden"
      >
        {items.filter(isBuilt).map((item) => {
          const Icon = ICONS[item.icon] ?? LayoutDashboard;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-w-16 flex-col items-center gap-0.5 rounded-md px-3 py-1.5 text-[11px]',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
