import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  CONSOLE_ROLES,
  MAINTENANCE_WRITE_ROLES,
  requireRole,
  VEHICLE_WRITE_ROLES,
} from '@/lib/auth';
import { strings } from '@/lib/strings';

import { SectionSkeleton } from '@/features/shared/section';
import { VehicleHeader } from '@/features/vehicles/components/vehicle-header';
import { getVehicle, getVehicleSummary } from '@/features/vehicles/queries';
import { DocumentList } from '@/features/vehicles/documents/components/document-list';
import { listVehicleDocuments } from '@/features/vehicles/documents/queries';
import { MaintenanceSection } from '@/features/maintenance/components/maintenance-section';
import { IssuesSection } from '@/features/issues/components/issues-section';
import { TripsSection } from '@/features/trips/components/trips-section';
import { RefuelsSection } from '@/features/refuels/components/refuels-section';
import { PartsUsedSection } from '@/features/parts/components/parts-used-section';
import { AlertsSection } from '@/features/alerts/components/alerts-section';
import { ServicesSection } from '@/features/service-rules/components/services-section';

export const metadata: Metadata = { title: strings.nav.vehicles };

/**
 * The vehicle detail page — the hub.
 *
 * Change 002-vehicles-documents-detail / T15.
 * BRD FR-VEH-05: "Each vehicle has a detail page showing its full history:
 * services, repairs, breakdowns, trip logs, fuel, parts used, costs and
 * upcoming alerts."
 *
 * This file composes and does nothing else. It holds no arithmetic — every
 * derived figure comes from v_vehicle_summary (decision D3) — and no section
 * imports another section's components.
 *
 * Each section is wrapped in its own Suspense boundary, so the header renders
 * as soon as the summary resolves and the eight reads stream in beside it
 * rather than blocking each other. A section whose query fails renders a
 * failed section and nothing more: the other seven are unaffected, and an
 * empty list never stands in for an error (FR-23, decision D5).
 */
export default async function VehicleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireRole(CONSOLE_ROLES);
  const { id } = await params;

  // The header blocks: without a vehicle there is no page to show.
  const summary = await getVehicleSummary(id);
  if (summary === null) notFound();

  const mayWrite = VEHICLE_WRITE_ROLES.includes(user.profile.role);
  const vehicle = await getVehicle(id);
  const documents = await listVehicleDocuments(id);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <VehicleHeader
        summary={summary}
        vehicle={vehicle}
        mayWrite={mayWrite}
        mayLogMaintenance={MAINTENANCE_WRITE_ROLES.includes(user.profile.role)}
      />

      <Card className="gap-4 py-4">
        <CardHeader className="gap-0 px-4">
          <CardTitle className="text-base font-medium">
            {strings.vehicles.detail.documents}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4">
          <DocumentList
            vehicleId={id}
            current={documents.current}
            superseded={documents.superseded}
            mayWrite={mayWrite}
          />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Suspense fallback={<SectionSkeleton title={strings.vehicles.detail.alerts} />}>
          <AlertsSection vehicleId={id} computedAt={summary.alerts_computed_at} />
        </Suspense>

        <Suspense fallback={<SectionSkeleton title={strings.services.title} />}>
          <ServicesSection vehicleId={id} />
        </Suspense>

        <Suspense fallback={<SectionSkeleton title={strings.vehicles.detail.issues} />}>
          <IssuesSection vehicleId={id} />
        </Suspense>

        <Suspense fallback={<SectionSkeleton title={strings.vehicles.detail.maintenance} />}>
          <MaintenanceSection vehicleId={id} />
        </Suspense>

        <Suspense fallback={<SectionSkeleton title={strings.vehicles.detail.parts} />}>
          <PartsUsedSection vehicleId={id} />
        </Suspense>

        <Suspense fallback={<SectionSkeleton title={strings.vehicles.detail.trips} />}>
          <TripsSection vehicleId={id} />
        </Suspense>

        <Suspense fallback={<SectionSkeleton title={strings.vehicles.detail.refuels} />}>
          <RefuelsSection
            vehicleId={id}
            economy={summary.litres_per_100km}
            fuelCost={summary.fuel_cost}
          />
        </Suspense>
      </div>
    </div>
  );
}
