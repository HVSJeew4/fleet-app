import { Suspense, type ReactNode } from 'react';
import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CONSOLE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { MonthTrend } from '@/features/dashboard/components/charts';
import { fleetDashboard } from '@/features/dashboard/queries';
import { PrintButton } from '@/features/reports/components/print-button';
import { RangeFilter } from '@/features/reports/components/range-filter';
import { Timeline } from '@/features/reports/components/timeline';
import {
  formatCount,
  formatDays,
  formatEur,
  formatEurPerKm,
  formatKm,
  formatL100,
  formatRange,
} from '@/features/reports/format';
import { vehicleTimeline } from '@/features/reports/queries';
import { rangeFromParams, romeToday } from '@/features/reports/schema';
import { ServicesSection } from '@/features/service-rules/components/services-section';
import { Section, SectionSkeleton } from '@/features/shared/section';
import { VehicleStatusBadge } from '@/features/shared/status-badge';
import { DocumentList } from '@/features/vehicles/documents/components/document-list';
import { listVehicleDocuments } from '@/features/vehicles/documents/queries';
import { getVehicle } from '@/features/vehicles/queries';

export const metadata: Metadata = { title: strings.reports.vehicleReport };

/**
 * The vehicle report.
 *
 * Change 008-dashboards-reports / T6. Spec FR-8, AC-13. Design D9.
 *
 * The totals and month series come from fn_fleet_dashboard limited to this
 * vehicle — the same function and definitions as the dashboard, so the two
 * pages cannot disagree about one truck. The fleet average beside the
 * consumption stays fleet-wide (FR-1).
 */

function Figure({ label, value, hint }: { label: string; value: string; hint?: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums">{value}</dd>
      {hint !== undefined ? <dd className="text-xs text-muted-foreground">{hint}</dd> : null}
    </div>
  );
}

export default async function VehicleReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(CONSOLE_ROLES);
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();

  const vehicle = await getVehicle(id);
  if (vehicle === null) notFound();

  const today = romeToday();
  // The vehicle comes from the path; a `vehicle` param in the query is ignored.
  const { vehicle: _ignored, ...base } = rangeFromParams(await searchParams, today);
  const range = { ...base, vehicle: id };

  const [report, timeline, documents] = await Promise.all([
    fleetDashboard(range),
    vehicleTimeline(id, range),
    listVehicleDocuments(id),
  ]);

  const v = strings.reports.vehicle;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight" data-testid="report-title">
            {v.title(vehicle.registration_no)}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>
              {vehicle.make} {vehicle.model}
            </span>
            <VehicleStatusBadge status={vehicle.status} />
            <span>· {formatRange(range)}</span>
          </div>
        </div>
        <div className="flex gap-2 print:hidden">
          <Button asChild variant="ghost" size="sm">
            <Link href={`/app/vehicles/${id}` as Route}>{v.backToVehicle}</Link>
          </Button>
          <PrintButton />
        </div>
      </div>

      <RangeFilter
        key={`range-${range.from}-${range.to}`}
        basePath={`/app/reports/vehicles/${id}`}
        range={base}
        today={today}
      />

      {report.status === 'failed' ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4" role="alert">
          <p className="text-sm text-destructive">{v.failed}</p>
        </div>
      ) : (
        <>
          <Card className="gap-3 py-4" data-testid="report-totals">
            <CardHeader className="gap-0 px-4">
              <CardTitle className="text-base font-medium">{v.totals}</CardTitle>
            </CardHeader>
            <CardContent className="px-4">
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Figure label={v.maintenanceCost} value={formatEur(report.data.totals.maintenance_cost)} />
                <Figure label={v.fuelCost} value={formatEur(report.data.totals.fuel_cost)} />
                <Figure label={v.distance} value={formatKm(report.data.totals.distance_km)} />
                <Figure
                  label={v.consumption}
                  value={formatL100(report.data.totals.litres_per_100km)}
                  hint={v.fleetAverage(formatL100(report.data.fleet_litres_per_100km))}
                />
                <Figure label={v.costPerKm} value={formatEurPerKm(report.data.totals.cost_per_km)} />
                <Figure label={v.breakdowns} value={formatCount(report.data.totals.breakdowns)} />
                <Figure label={v.downtime} value={formatDays(report.data.totals.downtime_days)} />
              </dl>
            </CardContent>
          </Card>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <MonthTrend
              title={v.fuelTrend}
              data={report.data.months.map((m) => ({ month: m.month, value: m.litres_per_100km }))}
              format="l100"
              kind="line"
              testId="report-fuel-trend"
            />
            <MonthTrend
              title={v.costPerMonth}
              data={report.data.months.map((m) => ({ month: m.month, value: m.maintenance_cost }))}
              format="eur"
              kind="bar"
              testId="report-cost-month"
            />
          </div>
        </>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Suspense fallback={<SectionSkeleton title={strings.services.title} />}>
          <ServicesSection vehicleId={id} />
        </Suspense>

        <Card className="gap-4 py-4" data-testid="report-documents">
          <CardHeader className="gap-0 px-4">
            <CardTitle className="text-base font-medium">{v.documents}</CardTitle>
          </CardHeader>
          <CardContent className="px-4">
            <DocumentList vehicleId={id} current={documents.current} superseded={[]} mayWrite={false} />
          </CardContent>
        </Card>
      </div>

      <Section title={v.timeline} result={timeline} emptyMessage={v.timelineEmpty}>
        {(rows) => <Timeline rows={rows} />}
      </Section>
    </div>
  );
}
