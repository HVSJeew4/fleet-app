'use client';

import Link from 'next/link';
import { useTheme } from 'next-themes';
import { Bell, LogOut, Moon, Sun } from 'lucide-react';

import { strings } from '@/lib/strings';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/lib/db';
import { signOut } from '@/app/(auth)/login/actions';

/**
 * Console header controls: alert bell, theme toggle, sign out.
 *
 * Change 001-foundation-auth-shell / T16. Spec FR-38.
 *
 * The bell (change 007, FR-12) links to the alerts inbox and counts open,
 * unacknowledged alerts: red when any is overdue or expired, amber otherwise.
 * BRD FR-ALR-06: "a notification bell, an alerts list, and colour-coded badges".
 */
export function UserMenu({
  fullName,
  role,
  bell,
}: {
  fullName: string;
  role: UserRole;
  /** Open unacknowledged alerts, and how many of them are overdue or expired (FR-12). */
  bell: { unacknowledged: number; urgent: number };
}) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <div className="flex items-center gap-1">
      <Link
        href="/app/alerts"
        aria-label={strings.alerts.bellLabel(bell.unacknowledged)}
        title={strings.alerts.bellLabel(bell.unacknowledged)}
        className="relative flex size-9 items-center justify-center rounded-md text-foreground/80 hover:bg-accent hover:text-accent-foreground"
        data-testid="alert-bell"
      >
        <Bell className="size-4" aria-hidden="true" />
        {bell.unacknowledged === 0 ? null : (
          <span
            data-testid="alert-bell-count"
            data-urgent={bell.urgent > 0}
            className={cn(
              'absolute -right-0.5 -top-0.5 min-w-4 rounded-full px-1 text-center text-[10px] font-semibold leading-4 text-background',
              bell.urgent > 0 ? 'bg-status-overdue' : 'bg-status-upcoming'
            )}
          >
            {bell.unacknowledged > 99 ? '99+' : bell.unacknowledged}
          </span>
        )}
      </Link>

      {/*
        Both icons are rendered and the `dark` class picks one, rather than
        branching on a `mounted` flag set in an effect. The theme is unknown
        during SSR, so a JS branch is a hydration mismatch and an effect to
        work around it is a cascading render. CSS knows the answer the moment
        next-themes writes the class, before React hydrates.
      */}
      <button
        type="button"
        onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
        aria-label={strings.common.theme}
        className="flex size-9 items-center justify-center rounded-md text-foreground/80 hover:bg-accent hover:text-accent-foreground"
      >
        <Moon className="size-4 dark:hidden" aria-hidden="true" />
        <Sun className="hidden size-4 dark:block" aria-hidden="true" />
      </button>

      <div className="mx-2 hidden text-right leading-tight sm:block">
        <p className="text-sm font-medium">{fullName}</p>
        <p className="text-xs text-muted-foreground">{strings.roles[role]}</p>
      </div>

      <form action={signOut}>
        <button
          type="submit"
          aria-label={strings.auth.signOut}
          title={strings.auth.signOut}
          className="flex size-9 items-center justify-center rounded-md text-foreground/80 hover:bg-accent hover:text-accent-foreground"
        >
          <LogOut className="size-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
