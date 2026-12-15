import 'server-only';

import { listVehicles } from '@/features/vehicles/queries';

import { openIssuesFor, partOptions, serviceTypesFor } from '../queries';
import type { VehicleOption } from './maintenance-table';

/**
 * Option lists for the maintenance pages.
 *
 * Change 004-maintenance-records / T6. Shared by the list, new and edit pages.
 */

/** The vehicles the caller may see, as select options. */
export async function vehicleOptions(): Promise<VehicleOption[]> {
  const vehicles = await listVehicles();
  return vehicles.flatMap((v) =>
    v.vehicle_id === null || v.registration_no === null
      ? []
      : [{ id: v.vehicle_id, registration_no: v.registration_no }]
  );
}

/** Everything the form offers, for one vehicle ('' when none is chosen yet). */
export async function maintenanceFormOptions(vehicleId: string, includeIssueId?: string | null) {
  const [vehicles, serviceTypes, issues, parts] = await Promise.all([
    vehicleOptions(),
    vehicleId === '' ? Promise.resolve([]) : serviceTypesFor(vehicleId),
    vehicleId === '' ? Promise.resolve([]) : openIssuesFor(vehicleId, includeIssueId),
    partOptions(),
  ]);

  return { vehicles, serviceTypes, issues, parts };
}

/** The first value of a search param, or ''. */
export function firstParam(value: string | string[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value;
  return first ?? '';
}
