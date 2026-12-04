import { Section } from '@/features/shared/section';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { TRIPS_PAGE_SIZE, recentTrips } from '../queries';

/**
 * Recent trips for one vehicle.
 *
 * Change 002-vehicles-documents-detail / T14. Spec FR-21.
 */
export async function TripsSection({ vehicleId }: { vehicleId: string }) {
  const result = await recentTrips(vehicleId);

  return (
    <Section
      title={strings.vehicles.detail.trips}
      result={result}
      limit={TRIPS_PAGE_SIZE}
      emptyMessage="No trips logged for this vehicle."
    >
      {(rows) => (
        <ul className="divide-y text-sm">
          {rows.map((t) => {
            const distance =
              t.end_odometer_km === null ? null : t.end_odometer_km - t.start_odometer_km;

            return (
              <li key={t.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                <span className="w-24 shrink-0 text-muted-foreground">
                  {formatDate(t.start_at)}
                </span>
                {/* Missing for an editor by design: the matrix gives them no
                    reach into other people's profiles, so RLS removes the
                    embed. */}
                <span>{t.driver?.full_name ?? '—'}</span>
                <span className="text-muted-foreground capitalize">{t.status}</span>
                <span className="ml-auto tabular-nums">
                  {distance === null
                    ? '—'
                    : `${distance.toLocaleString('en-GB')} ${strings.common.km}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
