import { Section } from '@/features/shared/section';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { REFUELS_PAGE_SIZE, recentRefuels } from '../queries';

/**
 * Recent refuels for one vehicle.
 *
 * Change 002-vehicles-documents-detail / T14. Spec FR-22. Decision D3.
 *
 * `economy` and `fuelCost` are passed in from v_vehicle_summary rather than
 * derived from the rows below. The rows are the latest twenty; the figures
 * cover the vehicle's whole life. Computing one from the other would put a
 * number on screen that looks like the dashboard's and is not.
 */
export async function RefuelsSection({
  vehicleId,
  economy,
  fuelCost,
}: {
  vehicleId: string;
  economy: number | null;
  fuelCost: number | null;
}) {
  const result = await recentRefuels(vehicleId);

  return (
    <Section
      title={strings.vehicles.detail.refuels}
      result={result}
      limit={REFUELS_PAGE_SIZE}
      emptyMessage="No refuels logged for this vehicle."
    >
      {(rows) => (
        <>
          <dl className="mb-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div>
              <dt className="text-muted-foreground">{strings.vehicles.detail.economy}</dt>
              <dd className="tabular-nums">
                {economy === null ? '—' : `${economy} ${strings.common.litresPer100Km}`}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Fuel cost</dt>
              <dd className="tabular-nums">
                {fuelCost === null
                  ? '—'
                  : `${strings.common.currency}${fuelCost.toLocaleString('en-GB', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}`}
              </dd>
            </div>
          </dl>

          <ul className="divide-y text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                <span className="w-24 shrink-0 text-muted-foreground">{formatDate(r.at)}</span>
                <span className="tabular-nums">
                  {r.litres} {strings.common.litres}
                </span>
                {r.location_text === null ? null : (
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {r.location_text}
                  </span>
                )}
                <span className="ml-auto tabular-nums">
                  {r.odometer_km.toLocaleString('en-GB')} {strings.common.km}
                </span>
                <span className="w-20 text-right tabular-nums">
                  {r.cost === null
                    ? '—'
                    : `${strings.common.currency}${r.cost.toLocaleString('en-GB', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}
