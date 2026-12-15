import { requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';
import { DriverSignOutButton } from '@/features/pwa/driver-sign-out';
import { RegisterServiceWorker } from '@/features/pwa/register-sw';

/**
 * Driver shell.
 *
 * Change 001-foundation-auth-shell / T17. Spec FR-40, FR-41.
 *
 * ARCHITECTURE 9.1, driver app: "one task per screen, big touch targets (at
 * least 48 px), numeric keypads for readings, dropdowns instead of typing, and
 * high contrast for sunlight."
 *
 * The `driver-shell` class applies the 48px floor to every control beneath it
 * (app/globals.css). Enforcing it once here is more reliable than remembering
 * it on each button, and the one that gets forgotten is the one a driver taps
 * at a service station in the rain.
 *
 * Change 005 / T7: the sync badge lives inside the driver app
 * (features/trips/components/driver), which owns the outbox. Sign-out clears
 * the phone's cached page and snapshot first (shared phones).
 */
export default async function DriverLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await requireRole(['driver']);

  return (
    <div className="driver-shell flex min-h-dvh flex-col bg-background">
      <RegisterServiceWorker />
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{strings.app.shortName}</p>
          <p className="truncate text-xs text-muted-foreground">
            {user.profile.full_name}
          </p>
        </div>

        <DriverSignOutButton />
      </header>

      <main className="flex-1 p-4">
        <div className="mx-auto w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
