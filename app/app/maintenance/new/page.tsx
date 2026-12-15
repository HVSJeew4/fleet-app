import type { Metadata } from 'next';

import { MAINTENANCE_WRITE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import {
  firstParam,
  maintenanceFormOptions,
} from '@/features/maintenance/components/form-options';
import { MaintenanceForm } from '@/features/maintenance/components/maintenance-form';

export const metadata: Metadata = { title: strings.maintenance.newRecord };

/**
 * Log a service or repair.
 *
 * Change 004-maintenance-records / T6. Spec FR-4. `?vehicle=<id>` preselects
 * the vehicle and loads its service types and open issues; `&issue=<id>`
 * then preselects one of those issues (change 006, FR-13).
 */
export default async function NewMaintenancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // requireRole, not authorizeRole: the Owner reads maintenance but may not
  // write it, and a mistyped URL should land them on their home, not an error.
  await requireRole(MAINTENANCE_WRITE_ROLES);

  const params = await searchParams;
  const vehicleParam = firstParam(params.vehicle);
  const issueParam = firstParam(params.issue);
  const options = await maintenanceFormOptions(vehicleParam);
  // Only a vehicle the caller can see is preselected.
  const vehicleId = options.vehicles.some((v) => v.id === vehicleParam) ? vehicleParam : '';
  // Change 006 D9 (Log repair): `?issue=` preselects an issue only when it is
  // one of the preselected vehicle's open issues the caller can see.
  const issueId =
    vehicleId !== '' && options.issues.some((i) => i.id === issueParam) ? issueParam : undefined;

  return (
    <div className="mx-auto w-full max-w-4xl">
      <h1 className="text-xl font-semibold tracking-tight">{strings.maintenance.newRecord}</h1>

      <div className="mt-6">
        <MaintenanceForm vehicleId={vehicleId} issueId={issueId} {...options} />
      </div>
    </div>
  );
}
