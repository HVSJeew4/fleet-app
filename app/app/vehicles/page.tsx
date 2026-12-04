import type { Metadata } from 'next';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { CONSOLE_ROLES, requireRole, VEHICLE_WRITE_ROLES } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { VehicleTable } from '@/features/vehicles/components/vehicle-table';
import { listVehicles } from '@/features/vehicles/queries';

export const metadata: Metadata = { title: strings.nav.vehicles };

/**
 * The vehicle list.
 *
 * Change 002-vehicles-documents-detail / T10. Spec FR-01 to FR-06.
 *
 * Every console role may read the list; RLS decides which rows come back, so
 * this page does not filter by role itself. The "add" button is hidden from
 * roles that may not write, which is presentation — the action and the
 * policies are what refuse the write (ARCHITECTURE 6.3).
 */
export default async function VehiclesPage() {
  const user = await requireRole(CONSOLE_ROLES);
  const vehicles = await listVehicles();

  const mayWrite = VEHICLE_WRITE_ROLES.includes(user.profile.role);

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{strings.vehicles.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{strings.vehicles.subtitle}</p>
        </div>

        {mayWrite ? (
          <Button asChild>
            <Link href="/app/vehicles/new">{strings.vehicles.add}</Link>
          </Button>
        ) : null}
      </div>

      <div className="mt-6">
        <VehicleTable vehicles={vehicles} />
      </div>
    </div>
  );
}
