import type { Metadata } from 'next';

import { requireRole, CONSOLE_ROLES } from '@/lib/auth';
import { strings } from '@/lib/strings';

export const metadata: Metadata = { title: strings.nav.dashboard };

/**
 * Change 001-foundation-auth-shell / T16.
 *
 * A placeholder on purpose. The real dashboard is change 006 and reads from
 * v_fleet_kpis and v_vehicle_summary, which already exist
 * (supabase/migrations/0006_views.sql).
 *
 * It shows no numbers at all rather than zeros: a KPI card reading 0 is
 * indistinguishable from a fleet with nothing wrong, and the client is going
 * to look at this screen.
 */
export default async function DashboardPage() {
  const user = await requireRole(CONSOLE_ROLES);

  return (
    <div className="mx-auto w-full max-w-6xl">
      <h1 className="text-xl font-semibold tracking-tight">
        {strings.nav.dashboard}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Signed in as {user.profile.full_name} ({strings.roles[user.profile.role]}).
      </p>

      <div className="mt-6 rounded-xl border border-dashed border-border bg-card p-6">
        <h2 className="text-base font-medium">{strings.placeholder.moduleTitle}</h2>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">
          {strings.placeholder.moduleBody}
        </p>
        <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
          <li>• Change 002 — vehicles, documents and the vehicle detail page</li>
          <li>• Change 003 — maintenance records, parts and stock</li>
          <li>• Change 004 — driver PWA: trips, refuels, issues, offline outbox</li>
          <li>• Change 005 — service rules, the alert engine and scheduled jobs</li>
          <li>• Change 006 — dashboards, reports and Excel export</li>
          <li>• Change 007 — Excel import, demo data and end-to-end tests</li>
        </ul>
      </div>
    </div>
  );
}
