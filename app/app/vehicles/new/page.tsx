import type { Metadata } from 'next';

import { authorizeRole, VEHICLE_WRITE_ROLES } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { VehicleForm } from '@/features/vehicles/components/vehicle-form';
import { listVehicleTypeSuggestions } from '@/features/vehicles/queries';

export const metadata: Metadata = { title: strings.vehicles.newTitle };

/**
 * Add a vehicle.
 *
 * Change 002-vehicles-documents-detail / T10. Spec FR-07.
 */
export default async function NewVehiclePage() {
  await authorizeRole(VEHICLE_WRITE_ROLES);
  const { types, fuels } = await listVehicleTypeSuggestions();

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-xl font-semibold tracking-tight">{strings.vehicles.newTitle}</h1>

      <div className="mt-6">
        <VehicleForm typeSuggestions={types} fuelSuggestions={fuels} />
      </div>
    </div>
  );
}
