import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { MAINTENANCE_WRITE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import {
  firstParam,
  maintenanceFormOptions,
} from '@/features/maintenance/components/form-options';
import { MaintenanceForm } from '@/features/maintenance/components/maintenance-form';
import { getMaintenance } from '@/features/maintenance/queries';

export const metadata: Metadata = { title: strings.maintenance.editRecord };

/**
 * Edit a maintenance record and its parts lines.
 *
 * Change 004-maintenance-records / T6. Spec FR-5. `?vehicle=<id>` is set when
 * the user moves the record to another vehicle, so that vehicle's options load.
 */
export default async function EditMaintenancePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // requireRole, not authorizeRole: the Owner reads maintenance but may not
  // write it, and a mistyped URL should land them on their home, not an error.
  await requireRole(MAINTENANCE_WRITE_ROLES);

  const { id } = await params;
  const detail = await getMaintenance(id);
  if (detail === null) notFound();

  const vehicleParam = firstParam((await searchParams).vehicle);
  const vehicleId = vehicleParam === '' ? detail.record.vehicle_id : vehicleParam;
  const options = await maintenanceFormOptions(
    vehicleId,
    vehicleId === detail.record.vehicle_id ? detail.record.issue_id : null
  );

  return (
    <div className="mx-auto w-full max-w-4xl">
      <h1 className="text-xl font-semibold tracking-tight">
        {strings.maintenance.editRecord}
        {detail.registration_no === null ? '' : ` — ${detail.registration_no}`}
      </h1>

      <div className="mt-6">
        <MaintenanceForm record={detail} vehicleId={vehicleId} {...options} />
      </div>
    </div>
  );
}
