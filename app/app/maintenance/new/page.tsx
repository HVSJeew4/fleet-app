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
 * the vehicle and loads its service types and open issues.
 */
export default async function NewMaintenancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // requireRole, not authorizeRole: the Owner reads maintenance but may not
  // write it, and a mistyped URL should land them on their home, not an error.
  await requireRole(MAINTENANCE_WRITE_ROLES);

  const vehicleParam = firstParam((await searchParams).vehicle);
  const options = await maintenanceFormOptions(vehicleParam);
  // Only a vehicle the caller can see is preselected.
  const vehicleId = options.vehicles.some((v) => v.id === vehicleParam) ? vehicleParam : '';

  return (
    <div className="mx-auto w-full max-w-4xl">
      <h1 className="text-xl font-semibold tracking-tight">{strings.maintenance.newRecord}</h1>

      <div className="mt-6">
        <MaintenanceForm vehicleId={vehicleId} {...options} />
      </div>
    </div>
  );
}
