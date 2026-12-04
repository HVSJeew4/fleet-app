import type { Metadata } from 'next';
import { CircleAlert, Fuel, LogIn, LogOut, TriangleAlert } from 'lucide-react';

import { requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

export const metadata: Metadata = { title: strings.driver.home };

/**
 * Driver home.
 *
 * Change 001-foundation-auth-shell / T17.
 *
 * ARCHITECTURE 9.2: "Home (current vehicle, active warnings, big action
 * buttons)". The buttons are laid out now and wired in change 004, so the
 * client can hold a phone at the demo and see the shape of the driver's day.
 *
 * They are disabled, not fake. BRD 13 wants drivers using this "without
 * training beyond a short demo"; a button that looks live and does nothing is
 * exactly how that trust is lost.
 */

const ACTIONS = [
  { key: 'start', label: strings.driver.startTrip, Icon: LogIn },
  { key: 'refuel', label: strings.driver.logRefuel, Icon: Fuel },
  { key: 'issue', label: strings.driver.reportIssue, Icon: TriangleAlert },
  { key: 'end', label: strings.driver.endTrip, Icon: LogOut },
] as const;

export default async function DriverHomePage() {
  await requireRole(['driver']);

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border border-border bg-card p-4">
        <h1 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {strings.driver.currentVehicle}
        </h1>
        <p className="mt-1 text-lg font-semibold">{strings.driver.noVehicle}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {strings.driver.noOpenTrip}
        </p>
      </section>

      <section
        aria-labelledby="warnings-heading"
        className="rounded-xl border border-border bg-card p-4"
      >
        <h2
          id="warnings-heading"
          className="text-xs font-medium uppercase tracking-wide text-muted-foreground"
        >
          {strings.driver.warnings}
        </h2>
        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
          {strings.driver.noWarnings}
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3">
        {ACTIONS.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            disabled
            title={strings.nav.comingSoon}
            className="flex min-h-24 cursor-not-allowed flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card p-4 text-sm font-medium text-muted-foreground/70"
          >
            <Icon className="size-6" aria-hidden="true" />
            {label}
          </button>
        ))}
      </section>

      <p className="text-center text-xs text-muted-foreground">
        {strings.placeholder.moduleBody}
      </p>
    </div>
  );
}
