import type { Metadata } from 'next';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CONSOLE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { vehicleOptions } from '@/features/maintenance/components/form-options';
import { VehiclePicker } from '@/features/reports/components/vehicle-picker';

export const metadata: Metadata = { title: strings.reports.title };

/**
 * The reports home.
 *
 * Change 008-dashboards-reports / T6. Spec FR-7.
 *
 * In 008 it offers the vehicle report; the fleet list reports and their
 * export are change 009.
 */
export default async function ReportsPage() {
  await requireRole(CONSOLE_ROLES);
  const vehicles = await vehicleOptions();
  const r = strings.reports;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{r.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{r.subtitle}</p>
      </div>

      <Card className="gap-4 py-4">
        <CardHeader className="gap-1 px-4">
          <CardTitle className="text-base font-medium">{r.vehicleReport}</CardTitle>
          <CardDescription>{r.vehicleReportBody}</CardDescription>
        </CardHeader>
        <CardContent className="px-4">
          <VehiclePicker vehicles={vehicles} />
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">{r.listReportsSoon}</p>
    </div>
  );
}
