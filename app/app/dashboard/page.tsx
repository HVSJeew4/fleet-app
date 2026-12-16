import type { Metadata } from 'next';

import { CONSOLE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { MonthTrend, RankedBars, ShareBars, type RankedPoint } from '@/features/dashboard/components/charts';
import { KpiCards } from '@/features/dashboard/components/kpi-cards';
import { LowStockTable } from '@/features/dashboard/components/low-stock-table';
import { ProblemTable } from '@/features/dashboard/components/problem-table';
import { fleetDashboard } from '@/features/dashboard/queries';
import type { DashboardVehicle } from '@/features/dashboard/schema';
import { vehicleOptions } from '@/features/maintenance/components/form-options';
import { RangeFilter } from '@/features/reports/components/range-filter';
import { rangeFromParams, romeToday } from '@/features/reports/schema';

export const metadata: Metadata = { title: strings.dashboard.title };

/**
 * The fleet dashboard.
 *
 * Change 008-dashboards-reports / T5. Spec FR-4 … FR-6, AC-11, AC-12. Design D7, D8.
 *
 * Every figure comes from one fn_fleet_dashboard call (NFR-2); this page only
 * picks which figures go in which chart. If that call fails, the page says so
 * and shows no numbers at all (FR-6) — a dashboard of zeros reads as a fleet
 * with nothing wrong.
 */

function ranked(
  vehicles: DashboardVehicle[],
  pick: (v: DashboardVehicle) => number | null
): RankedPoint[] {
  return vehicles.flatMap((v) => {
    const value = pick(v);
    return value === null || value <= 0 ? [] : [{ id: v.vehicle_id, label: v.registration_no, value }];
  });
}

const CATEGORY_LABELS: Record<string, string> = strings.parts.categories;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(CONSOLE_ROLES);
  const today = romeToday();
  const range = rangeFromParams(await searchParams, today);

  const [result, vehicles] = await Promise.all([fleetDashboard(range), vehicleOptions()]);

  const oneVehicle =
    range.vehicle !== undefined ? vehicles.find((v) => v.id === range.vehicle) : undefined;
  const d = strings.dashboard;
  const c = d.charts;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{d.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{d.subtitle}</p>
      </div>

      <RangeFilter
        key={`range-${range.from}-${range.to}-${range.vehicle ?? ''}`}
        basePath="/app/dashboard"
        range={range}
        today={today}
        vehicles={vehicles}
      />

      {result.status === 'failed' ? (
        <div
          className="rounded-md border border-destructive/40 bg-destructive/5 p-4"
          role="alert"
          data-testid="dashboard-failed"
        >
          <p className="text-sm font-medium text-destructive">{d.failedTitle}</p>
          <p className="mt-1 text-sm text-muted-foreground">{d.failedBody}</p>
        </div>
      ) : (
        <>
          <KpiCards data={result.data} />

          {range.vehicle !== undefined ? (
            <p
              className="rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground"
              data-testid="one-vehicle-note"
            >
              {d.oneVehicle(oneVehicle?.registration_no ?? '')}
            </p>
          ) : null}

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <MonthTrend
              title={c.maintenancePerMonth}
              data={result.data.months.map((m) => ({ month: m.month, value: m.maintenance_cost }))}
              format="eur"
              kind="line"
              testId="chart-maintenance-month"
            />
            {range.vehicle === undefined ? (
              <RankedBars
                title={c.costPerVehicle}
                data={ranked(result.data.vehicles, (v) => v.maintenance_cost)}
                format="eur"
                testId="chart-cost-per-vehicle"
              />
            ) : null}
            <ShareBars
              title={c.costByCategory}
              data={result.data.by_category.map((x) => ({
                label: CATEGORY_LABELS[x.category] ?? x.category,
                cost: x.cost,
                count: x.count,
              }))}
              testId="chart-category"
            />
            <MonthTrend
              title={c.breakdownsPerMonth}
              data={result.data.months.map((m) => ({ month: m.month, value: m.breakdowns }))}
              format="count"
              kind="bar"
              testId="chart-breakdowns-month"
            />
            {range.vehicle === undefined ? (
              <RankedBars
                title={c.breakdownsPerVehicle}
                data={ranked(result.data.vehicles, (v) => v.breakdowns)}
                format="count"
                testId="chart-breakdowns-vehicle"
              />
            ) : null}
            <MonthTrend
              title={c.distancePerMonth}
              data={result.data.months.map((m) => ({ month: m.month, value: m.distance_km }))}
              format="km"
              kind="bar"
              testId="chart-distance-month"
            />
            {range.vehicle === undefined ? (
              <RankedBars
                title={c.consumptionPerVehicle}
                data={ranked(result.data.vehicles, (v) => v.litres_per_100km)}
                format="l100"
                reference={result.data.fleet_litres_per_100km}
                testId="chart-consumption-vehicle"
              />
            ) : null}
            <MonthTrend
              title={c.fuelCostPerMonth}
              data={result.data.months.map((m) => ({ month: m.month, value: m.fuel_cost }))}
              format="eur"
              kind="line"
              testId="chart-fuel-month"
            />
            {range.vehicle === undefined ? (
              <>
                <RankedBars
                  title={c.downtimePerVehicle}
                  data={ranked(result.data.vehicles, (v) => v.downtime_days)}
                  format="days"
                  testId="chart-downtime-vehicle"
                />
                <RankedBars
                  title={c.costPerKmPerVehicle}
                  data={ranked(result.data.vehicles, (v) => v.cost_per_km)}
                  format="eurPerKm"
                  testId="chart-cost-km-vehicle"
                />
              </>
            ) : null}
            <ShareBars
              title={c.plannedVsUnplanned}
              data={[
                { label: c.planned, ...result.data.by_type.planned },
                { label: c.unplanned, ...result.data.by_type.unplanned },
              ]}
              testId="chart-planned"
            />
            <ShareBars
              title={c.byPerformer}
              data={[
                { label: strings.maintenance.performedBy.in_house, ...result.data.by_performer.in_house },
                { label: strings.maintenance.performedBy.driver, ...result.data.by_performer.driver },
                { label: strings.maintenance.performedBy.external, ...result.data.by_performer.external },
              ]}
              testId="chart-performer"
            />
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <ProblemTable rows={result.data.top_problems} range={range} />
            <LowStockTable stock={result.data.stock} />
          </div>
        </>
      )}
    </div>
  );
}
