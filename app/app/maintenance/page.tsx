import type { Metadata } from 'next';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { CONSOLE_ROLES, MAINTENANCE_WRITE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { vehicleOptions } from '@/features/maintenance/components/form-options';
import { MaintenanceTable } from '@/features/maintenance/components/maintenance-table';
import { listMaintenance, MAINTENANCE_LIST_PAGE_SIZE } from '@/features/maintenance/queries';
import { parseMaintenanceFilters } from '@/features/maintenance/schema';

export const metadata: Metadata = { title: strings.maintenance.title };

/**
 * Every maintenance record the caller may see, filtered and paged in the query.
 *
 * Change 004-maintenance-records / T6. Spec FR-1.
 *
 * "Log maintenance" is hidden from roles that may not write (the Owner); the
 * action and RLS are what actually refuse.
 */
export default async function MaintenancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireRole(CONSOLE_ROLES);
  const filters = parseMaintenanceFilters(await searchParams);

  const [{ rows, total }, vehicles] = await Promise.all([
    listMaintenance(filters),
    vehicleOptions(),
  ]);

  const mayWrite = MAINTENANCE_WRITE_ROLES.includes(user.profile.role);

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{strings.maintenance.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{strings.maintenance.subtitle}</p>
        </div>

        {mayWrite ? (
          <Button asChild>
            <Link href="/app/maintenance/new" data-testid="maintenance-new">
              {strings.maintenance.newRecord}
            </Link>
          </Button>
        ) : null}
      </div>

      <div className="mt-6">
        <MaintenanceTable
          // A new URL resets the typed filter boxes to what the URL says.
          key={JSON.stringify(filters)}
          rows={rows}
          total={total}
          filters={filters}
          pageSize={MAINTENANCE_LIST_PAGE_SIZE}
          vehicles={vehicles}
        />
      </div>
    </div>
  );
}
