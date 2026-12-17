import type { Metadata, Route } from 'next';
import Link from 'next/link';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CONSOLE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { vehicleOptions } from '@/features/maintenance/components/form-options';
import { REPORTS } from '@/features/reports/definitions/registry';
import { VehiclePicker } from '@/features/reports/components/vehicle-picker';

export const metadata: Metadata = { title: strings.reports.title };

/**
 * The reports home.
 *
 * Change 008-dashboards-reports / T6 (vehicle report); change 009 / T5 adds
 * the six fleet lists (spec FR-8).
 */
export default async function ReportsPage() {
  await requireRole(CONSOLE_ROLES);
  const vehicles = await vehicleOptions();
  const r = strings.reports;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{r.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{r.subtitle}</p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-medium">{r.list.heading}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.values(REPORTS).map((def) => (
            <Link
              key={def.slug}
              href={`/app/reports/${def.slug}` as Route}
              className="group rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
              data-testid={`report-link-${def.slug}`}
            >
              <Card className="h-full gap-1 py-4 transition-colors group-hover:bg-muted/50">
                <CardHeader className="gap-1 px-4">
                  <CardTitle className="text-sm font-medium">{def.title}</CardTitle>
                  <CardDescription className="text-xs">{def.description}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <Card className="gap-4 py-4">
        <CardHeader className="gap-1 px-4">
          <CardTitle className="text-base font-medium">{r.vehicleReport}</CardTitle>
          <CardDescription>{r.vehicleReportBody}</CardDescription>
        </CardHeader>
        <CardContent className="px-4">
          <VehiclePicker vehicles={vehicles} />
        </CardContent>
      </Card>
    </div>
  );
}
