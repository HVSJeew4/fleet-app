import { Section } from '@/features/shared/section';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import {
  TRIPS_PAGE_SIZE,
  recentTrips,
  tripCheckSummaries,
  type TripCheckSummary,
} from '../queries';

/**
 * Recent trips for one vehicle.
 *
 * Change 002-vehicles-documents-detail / T14. Spec FR-21.
 */
export async function TripsSection({ vehicleId }: { vehicleId: string }) {
  const result = await recentTrips(vehicleId);
  const checks = await tripCheckSummaries(
    result.status === 'ok' ? result.rows.flatMap((t) => (t.trip_id === null ? [] : [t.trip_id])) : []
  );

  return (
    <Section
      title={strings.vehicles.detail.trips}
      result={result}
      limit={TRIPS_PAGE_SIZE}
      emptyMessage="No trips logged for this vehicle."
    >
      {(rows) => (
        <ul className="divide-y text-sm">
          {rows.map((t) => (
            <li key={t.trip_id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
              <span className="w-24 shrink-0 text-muted-foreground">
                {formatDate(t.start_at)}
              </span>
              {/* Missing for an editor by design: the matrix gives them no
                  reach into other people's profiles, so RLS removes the
                  embed. */}
              <span>{t.driver?.full_name ?? '—'}</span>
              <span className="text-muted-foreground capitalize">{t.status}</span>
              <CheckSummary summary={t.trip_id === null ? undefined : checks.get(t.trip_id)} />
              {/* distance_km comes from v_trip_metrics (AC-16). */}
              <span className="ml-auto tabular-nums">
                {t.distance_km === null
                  ? '—'
                  : `${t.distance_km.toLocaleString('en-GB')} ${strings.common.km}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Spec FR-20: "Checks OK", or "n Not OK" in the red status colour. */
function CheckSummary({ summary }: { summary: TripCheckSummary | undefined }) {
  if (summary === undefined || summary.total === 0) {
    return <span className="text-muted-foreground">—</span>;
  }
  if (summary.notOk.length === 0) {
    return <span className="text-status-ok">{strings.vehicles.detail.checksOk}</span>;
  }
  return (
    <span
      data-testid="trip-checks-not-ok"
      title={summary.notOk.join(', ')}
      className="rounded px-1.5 bg-status-overdue-surface text-status-overdue"
    >
      {strings.vehicles.detail.checksNotOk(summary.notOk.length)}
    </span>
  );
}
