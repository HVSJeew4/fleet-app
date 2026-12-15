import type { Metadata } from 'next';

import { CONSOLE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { AlertInbox } from '@/features/alerts/components/alert-inbox';
import { formatRomeDateTime } from '@/features/alerts/components/format';
import { InboxFilters } from '@/features/alerts/components/inbox-filters';
import { alertInbox, lastChecked } from '@/features/alerts/queries';
import { parseAlertFilters } from '@/features/alerts/schema';
import { vehicleOptions } from '@/features/maintenance/components/form-options';

export const metadata: Metadata = { title: strings.alerts.title };

/**
 * The alerts inbox.
 *
 * Change 007-service-rules-alerts / T5. Spec FR-8 … FR-11, AC-12.
 *
 * Every console role reads and acknowledges (ARCHITECTURE 6.2). Levels come
 * from the database; this page only filters and displays them.
 */
export default async function AlertsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(CONSOLE_ROLES);
  const filters = parseAlertFilters(await searchParams);

  const [inbox, vehicles, checkedAt] = await Promise.all([
    alertInbox(filters),
    vehicleOptions(),
    lastChecked(),
  ]);

  const unfiltered =
    filters.type === undefined && filters.level === undefined && filters.vehicle === undefined;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{strings.alerts.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{strings.alerts.subtitle}</p>
        </div>
        <p className="text-sm text-muted-foreground" data-testid="alerts-last-checked">
          {strings.alerts.lastChecked}:{' '}
          {checkedAt === null ? strings.alerts.notChecked : formatRomeDateTime(checkedAt)}
        </p>
      </div>

      <InboxFilters key={JSON.stringify(filters)} filters={filters} vehicles={vehicles} />

      <AlertInbox
        key={JSON.stringify(filters)}
        rows={inbox.rows}
        total={inbox.total}
        emptyMessage={
          unfiltered && filters.ack === 'open'
            ? strings.alerts.emptyUnacknowledged
            : strings.alerts.empty
        }
      />
    </div>
  );
}
