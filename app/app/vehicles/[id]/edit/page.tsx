import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { authorizeRole, VEHICLE_WRITE_ROLES } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { VehicleForm } from '@/features/vehicles/components/vehicle-form';
import { getVehicle, listVehicleTypeSuggestions } from '@/features/vehicles/queries';

export const metadata: Metadata = { title: strings.vehicles.edit };

/**
 * Edit a vehicle.
 *
 * Change 002-vehicles-documents-detail / T10. Spec FR-08.
 *
 * A vehicle RLS hides and a vehicle that does not exist both reach notFound.
 * Telling someone that a registration they cannot see nonetheless exists is
 * information they were not granted.
 */
export default async function EditVehiclePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await authorizeRole(VEHICLE_WRITE_ROLES);

  const { id } = await params;
  const [vehicle, { types, fuels }] = await Promise.all([
    getVehicle(id),
    listVehicleTypeSuggestions(),
  ]);

  if (vehicle === null) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-xl font-semibold tracking-tight">
        {strings.vehicles.edit} — {vehicle.registration_no}
      </h1>

      <div className="mt-6">
        <VehicleForm vehicle={vehicle} typeSuggestions={types} fuelSuggestions={fuels} />
      </div>
    </div>
  );
}
