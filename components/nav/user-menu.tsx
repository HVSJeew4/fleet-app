'use client';

import { useTheme } from 'next-themes';
import { Bell, LogOut, Moon, Sun } from 'lucide-react';

import { strings } from '@/lib/strings';
import type { UserRole } from '@/lib/database.types';
import { signOut } from '@/app/(auth)/login/actions';

/**
 * Console header controls: alert bell, theme toggle, sign out.
 *
 * Change 001-foundation-auth-shell / T16. Spec FR-38.
 *
 * The bell is a placeholder. BRD FR-ALR-06 wants "a notification bell, an
 * alerts list, and colour-coded badges on vehicles"; the alerts module is
 * change 005. It renders with no count rather than a fake one — a demo badge
 * reading "3" would be a lie told to the client.
 */
export function UserMenu({
  fullName,
  role,
}: {
  fullName: string;
  role: UserRole;
}) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        disabled
        title={strings.nav.comingSoon}
        aria-label={strings.nav.notifications}
        className="relative flex size-9 cursor-not-allowed items-center justify-center rounded-md text-muted-foreground/60"
      >
        <Bell className="size-4" aria-hidden="true" />
      </button>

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
