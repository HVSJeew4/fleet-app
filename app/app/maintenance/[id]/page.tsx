import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { Route } from 'next';
import { notFound } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  CONSOLE_ROLES,
  MAINTENANCE_DELETE_ROLES,
  MAINTENANCE_WRITE_ROLES,
  requireRole,
} from '@/lib/auth';
import { serviceTypeLabel } from '@/lib/domain/service-type';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { DeleteMaintenanceDialog } from '@/features/maintenance/components/delete-maintenance-dialog';
import { RecordMovements } from '@/features/maintenance/components/record-movements';
import { getMaintenance } from '@/features/maintenance/queries';
import { formatEur, formatQty } from '@/features/parts/components/format';
import { SectionSkeleton } from '@/features/shared/section';

export const metadata: Metadata = { title: strings.maintenance.title };

/** A stored timestamp as date and time, in the same digits it was saved with. */
function dateTime(value: string | null): string | null {
  return value === null ? null : value.slice(0, 16).replace('T', ' ');
}

/**
 * One maintenance record: every field, its linked issue, its parts lines and
 * the stock movements it caused.
 *
 * Change 004-maintenance-records / T6. Spec FR-2, FR-8, FR-14.
 *
 * Edit is for writers, Delete for the Fleet Manager only (presentation only --
 * the actions, the database function and RLS refuse regardless).
 */
export default async function MaintenanceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireRole(CONSOLE_ROLES);
  const { id } = await params;

  const detail = await getMaintenance(id);
  if (detail === null) notFound();

  const { record, lines, issue } = detail;
  const mayWrite = MAINTENANCE_WRITE_ROLES.includes(user.profile.role);
  const mayDelete = MAINTENANCE_DELETE_ROLES.includes(user.profile.role);

  const d = strings.maintenance.detail;
  const downtimeStart = dateTime(record.downtime_start);
  const downtimeEnd = dateTime(record.downtime_end);

  const facts: { label: string; value: string }[] = [
    { label: d.date, value: formatDate(record.date) },
    { label: d.odometer, value: `${record.odometer_km.toLocaleString('en-GB')} ${strings.common.km}` },
    { label: d.type, value: strings.maintenance.recordTypes[record.record_type] },
    { label: d.category, value: strings.parts.categories[record.category] },
    { label: d.serviceType, value: serviceTypeLabel(record.service_type) || '—' },
    { label: d.performedBy, value: strings.maintenance.performedBy[record.performed_by] },
    {
      label: d.garage,
      value:
        [record.garage_name, record.garage_location]
          .filter((v): v is string => v !== null && v !== '')
          .join(', ') || '—',
    },
    { label: d.faultCodes, value: record.fault_codes ?? '—' },
    {
      label: d.downtime,
      value:
        downtimeStart === null && downtimeEnd === null
          ? '—'
          : `${downtimeStart ?? '—'} → ${downtimeEnd ?? '—'}`,
    },
    { label: d.labourHours, value: formatQty(record.labour_hours) },
    { label: d.labourCost, value: formatEur(record.labour_cost) },
    { label: d.partsCost, value: formatEur(record.parts_cost) },
    { label: d.totalCost, value: formatEur(record.total_cost) },
  ];

  const texts: { label: string; value: string | null }[] = [
    { label: d.problem, value: record.problem },
    { label: d.workDone, value: record.work_done },
    { label: d.notes, value: record.notes },
  ];

  const partNames = Object.fromEntries(
    lines.map((l) => [
      l.part_id,
      l.part_no === null ? (l.part_name ?? '—') : `${l.part_no} — ${l.part_name ?? ''}`,
    ])
  );

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6" data-testid="maintenance-detail">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {strings.maintenance.recordTypes[record.record_type]} · {formatDate(record.date)}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {d.vehicle}:{' '}
            <Link
              href={`/app/vehicles/${record.vehicle_id}` as Route}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              {detail.registration_no ?? '—'}
            </Link>
          </p>
        </div>

        {mayWrite || mayDelete ? (
          <div className="flex flex-wrap items-start gap-2">
            {mayWrite ? (
              <Button asChild variant="outline">
                <Link
                  href={`/app/maintenance/${record.id}/edit` as Route}
                  data-testid="maintenance-edit"
                >
                  {d.edit}
                </Link>
              </Button>
            ) : null}
            {mayDelete ? (
              <DeleteMaintenanceDialog recordId={record.id} linkedToIssue={issue !== null} />
            ) : null}
          </div>
        ) : null}
      </div>

      <Card className="py-4">
        <CardContent className="flex flex-col gap-4 px-4">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
            {facts.map((f) => (
              <div key={f.label}>
                <dt className="text-muted-foreground">{f.label}</dt>
                <dd className="font-medium tabular-nums">{f.value}</dd>
              </div>
            ))}
          </dl>

          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            {texts.map((t) => (
              <div key={t.label}>
                <dt className="text-muted-foreground">{t.label}</dt>
                <dd className="whitespace-pre-line">{t.value ?? '—'}</dd>
              </div>
            ))}
          </dl>

          <div className="text-sm">
            <span className="text-muted-foreground">{d.linkedIssue}: </span>
            {issue === null ? (
              <span>{d.noLinkedIssue}</span>
            ) : (
              <span className="font-medium" data-testid="maintenance-linked-issue">
                {issue.description}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="gap-4 py-4">
        <CardHeader className="gap-0 px-4">
          <CardTitle className="text-base font-medium">{d.lines}</CardTitle>
        </CardHeader>
        <CardContent className="px-4">
          {lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">{d.linesEmpty}</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{strings.maintenance.form.part}</TableHead>
                    <TableHead className="text-right">{strings.maintenance.form.quantity}</TableHead>
                    <TableHead className="text-right">{strings.maintenance.form.unitCost}</TableHead>
                    <TableHead className="text-right">{strings.maintenance.form.lineTotal}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((l) => (
                    <TableRow key={l.id} data-testid="maintenance-line-row">
                      <TableCell>
                        <Link
                          href={`/app/parts/${l.part_id}` as Route}
                          className="underline-offset-4 hover:underline"
                        >
                          {partNames[l.part_id]}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatQty(l.quantity)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEur(l.unit_cost)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEur(Math.round(l.quantity * l.unit_cost * 100) / 100)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Suspense fallback={<SectionSkeleton title={d.movements} />}>
        <RecordMovements recordId={record.id} partNames={partNames} />
      </Suspense>
    </div>
  );
}
