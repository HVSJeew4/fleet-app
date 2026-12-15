import Link from 'next/link';
import type { Route } from 'next';

import { Button } from '@/components/ui/button';
import { strings } from '@/lib/strings';
import type { VehicleRow, VehicleStatus, VehicleSummaryRow } from '@/lib/db';

import { setVehicleActive } from '../actions';
import { lastComputedLabel } from './last-computed';
import { AlertLevelBadge, VehicleStatusBadge } from '@/features/shared/status-badge';

/**
 * The top of the vehicle detail page.
 *
 * Change 002-vehicles-documents-detail / T15. Spec FR-18, FR-22, FR-25.
 * Decisions D1, D3, D4.
 *
 * Every figure here comes from v_vehicle_summary. None of them is computed in
 * this file, and that is deliberate rather than incidental: the same cost per
 * km appears on the dashboard in change 006, and two places computing it from
 * different row sets is how two screens come to disagree about one truck
 * (CLAUDE.md rule 3).
 *
 * There is no delete control, and there is no space left for one. A vehicle is
 * retired with `inactive`, which keeps the history the client is paying to
 * have (decision D1) — and the button says so, because a missing delete that
 * nobody explains reads as a missing feature.
 */

function Figure({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium tabular-nums">{value}</dd>
      {hint === undefined ? null : (
        <dd className="text-xs text-muted-foreground">{hint}</dd>
      )}
    </div>
  );
}

function money(value: number | null): string {
  if (value === null) return '—';
  return `${strings.common.currency}${value.toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function VehicleHeader({
  summary,
  vehicle,
  mayWrite,
  mayLogMaintenance = false,
}: {
  summary: VehicleSummaryRow;
  vehicle: VehicleRow | null;
  mayWrite: boolean;
  /** Change 004 / T6: maintenance writers (not the Owner) get "Log maintenance". */
  mayLogMaintenance?: boolean;
}) {
  const id = summary.vehicle_id ?? '';
  const isInactive = summary.status === 'inactive';

  return (
    <header className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight">
              {summary.registration_no}
            </h1>
            <VehicleStatusBadge status={summary.status as VehicleStatus} />
            {/* Decision D4: grey and explicit when nothing has evaluated this
                vehicle yet. pg_cron arrives in change 005, so until then this
                is the ordinary case — and green would be a claim nobody has
                checked. */}
            <AlertLevelBadge level={summary.worst_alert_level} />
          </div>

          <p className="mt-1 text-sm text-muted-foreground">
            {summary.make} {summary.model}
            {vehicle?.year === null || vehicle?.year === undefined ? '' : ` · ${vehicle.year}`}
            {summary.vehicle_type === null ? '' : ` · ${summary.vehicle_type}`}
            {vehicle?.vin === null || vehicle?.vin === undefined ? '' : ` · ${vehicle.vin}`}
          </p>
        </div>

        {mayWrite || mayLogMaintenance ? (
          <div className="flex flex-wrap items-center gap-2">
            {mayLogMaintenance ? (
              <Button asChild size="sm">
                <Link
                  href={`/app/maintenance/new?vehicle=${id}` as Route}
                  data-testid="vehicle-log-maintenance"
                >
                  {strings.maintenance.logForVehicle}
                </Link>
              </Button>
            ) : null}

            {mayWrite ? (
              <>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/app/vehicles/${id}/edit` as Route}>{strings.vehicles.edit}</Link>
                </Button>

                <form action={setVehicleActive}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="active" value={isInactive ? 'true' : 'false'} />
                  <Button type="submit" variant="ghost" size="sm">
                    {isInactive ? strings.vehicles.reactivate : strings.vehicles.deactivate}
                  </Button>
                </form>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Said once, where the missing delete would have been. */}
      {mayWrite && !isInactive ? (
        <p className="max-w-prose text-xs text-muted-foreground">
          {strings.vehicles.deactivateExplain}
        </p>
      ) : null}

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
        <Figure
          label={strings.vehicles.fields.currentOdometerKm}
          value={`${(summary.current_odometer_km ?? 0).toLocaleString('en-GB')} ${strings.common.km}`}
        />
        <Figure
          label={strings.vehicles.detail.distance}
          value={`${(summary.distance_km ?? 0).toLocaleString('en-GB')} ${strings.common.km}`}
        />
        <Figure
          label={strings.vehicles.detail.totalCost}
          value={money(summary.total_maintenance_cost)}
          hint={`${summary.maintenance_count ?? 0} records`}
        />
        <Figure
          label={strings.vehicles.detail.costPerKm}
          value={money(summary.cost_per_km)}
        />
        <Figure
          label={strings.vehicles.detail.economy}
          value={
            summary.litres_per_100km === null
              ? '—'
              : `${summary.litres_per_100km} ${strings.common.litresPer100Km}`
          }
        />
        <Figure
          label={strings.vehicles.detail.downtime}
          value={`${Math.round(summary.downtime_days ?? 0)} ${strings.vehicles.detail.downtimeDays}`}
          hint={`${summary.breakdown_count ?? 0} ${strings.vehicles.detail.breakdowns.toLowerCase()}`}
        />
      </dl>

      <p className="text-xs text-muted-foreground">
        {lastComputedLabel(summary.alerts_computed_at)}
      </p>
    </header>
  );
}
