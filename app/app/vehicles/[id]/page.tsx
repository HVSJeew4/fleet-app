import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { CONSOLE_ROLES, requireRole } from '@/lib/auth';
import { strings } from '@/lib/strings';

import { getVehicleSummary } from '@/features/vehicles/queries';

export const metadata: Metadata = { title: strings.nav.vehicles };

/**
 * The vehicle detail page — the hub (BRD FR-VEH-05).
 *
 * Change 002-vehicles-documents-detail / T10, completed in T15.
 *
 * The route exists from T10 because the list links every row here; the header
 * is below and the eight history sections arrive in T15. It renders real data
 * now rather than a placeholder, so a half-built page never claims a vehicle
 * has no maintenance when the truth is that nobody has written that section.
 */
export default async function VehicleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole(CONSOLE_ROLES);

  const { id } = await params;
  const summary = await getVehicleSummary(id);

  if (summary === null) notFound();

  return (
    <div className="mx-auto w-full max-w-7xl">
      <h1 className="text-xl font-semibold tracking-tight">{summary.registration_no}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {summary.make} {summary.model}
      </p>
    </div>
  );
}
