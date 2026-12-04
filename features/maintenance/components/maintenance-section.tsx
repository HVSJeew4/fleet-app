import { Section } from '@/features/shared/section';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { MAINTENANCE_PAGE_SIZE, recentMaintenance } from '../queries';

/**
 * Maintenance history for one vehicle.
 *
 * Change 002-vehicles-documents-detail / T13. Spec FR-19.
 *
 * An async server component, so it is its own boundary on the detail page: if
 * this query fails the section says so and the other seven still render
 * (FR-23).
 */
export async function MaintenanceSection({ vehicleId }: { vehicleId: string }) {
  const result = await recentMaintenance(vehicleId);

  return (
    <Section
      title={strings.vehicles.detail.maintenance}
      result={result}
      limit={MAINTENANCE_PAGE_SIZE}
      emptyMessage="No services or repairs recorded for this vehicle."
    >
      {(rows) => (
        <ul className="divide-y text-sm">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
              <span className="w-24 shrink-0 text-muted-foreground">{formatDate(r.date)}</span>
              <span className="font-medium capitalize">{r.record_type}</span>
              <span className="text-muted-foreground capitalize">{r.category}</span>
              {r.work_done === null ? null : (
                <span className="min-w-0 flex-1 truncate">{r.work_done}</span>
              )}
              <span className="ml-auto tabular-nums">
                {r.odometer_km.toLocaleString('en-GB')} {strings.common.km}
              </span>
              <span className="w-24 text-right tabular-nums">
                {strings.common.currency}
                {(r.total_cost ?? 0).toLocaleString('en-GB', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
