import type { ReactNode } from 'react';
import Link from 'next/link';
import type { Route } from 'next';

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
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { formatEur } from '@/features/parts/components/format';
import { IssueSeverityBadge, IssueStatusBadge } from '@/features/shared/status-badge';

import type { IssueDetail as IssueDetailData } from '../queries';
import { formatIssueTime } from './format';
import { IssueStatusActions } from './issue-status-actions';

/**
 * One issue: every field, its vehicle, reporter, trip, the driver's fix and
 * the repairs linked to it (FR-10). Writers get the status moves and Log
 * repair; the Owner sees neither.
 */
export function IssueDetail({ detail, mayWrite }: { detail: IssueDetailData; mayWrite: boolean }) {
  const { issue, repairs } = detail;
  const d = strings.issues.detail;
  const unresolved = issue.status !== 'resolved';

  const facts: { label: string; value: ReactNode; testId?: string }[] = [
    { label: d.severity, value: <IssueSeverityBadge severity={issue.severity} /> },
    { label: d.category, value: strings.parts.categories[issue.category] },
    { label: d.reportedBy, value: detail.reporter ?? strings.common.unknownUser },
    { label: d.reportedAt, value: formatIssueTime(issue.reported_at) },
    { label: d.location, value: issue.location_text ?? '—' },
    {
      label: d.odometer,
      value:
        issue.odometer_km === null
          ? '—'
          : `${issue.odometer_km.toLocaleString('en-GB')} ${strings.common.km}`,
    },
    {
      label: d.trip,
      value: detail.trip_start_at === null ? d.noTrip : formatIssueTime(detail.trip_start_at),
    },
    { label: d.fixedByDriver, value: issue.fixed_by_driver ? d.yes : d.notFixedByDriver },
    { label: d.driverCost, value: formatEur(issue.driver_cost), testId: 'issue-driver-cost' },
  ];

  return (
    <div className="flex flex-col gap-6" data-testid="issue-detail">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">
              {strings.parts.categories[issue.category]} ·{' '}
              {strings.issues.severities[issue.severity]}
            </h1>
            <IssueStatusBadge status={issue.status} data-testid="issue-status" />
          </div>
          <p className="text-sm text-muted-foreground">
            {d.vehicle}:{' '}
            <Link
              href={`/app/vehicles/${issue.vehicle_id}` as Route}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              {detail.registration_no ?? '—'}
            </Link>
          </p>
        </div>

        {mayWrite && unresolved ? (
          <div className="flex flex-col items-end gap-2">
            <IssueStatusActions issueId={issue.id} status={issue.status} />
            <Button asChild variant="outline">
              <Link
                href={
                  `/app/maintenance/new?vehicle=${issue.vehicle_id}&issue=${issue.id}` as Route
                }
                data-testid="issue-log-repair"
              >
                {strings.issues.actions.logRepair}
              </Link>
            </Button>
          </div>
        ) : null}
      </div>

      <Card className="py-4">
        <CardContent className="flex flex-col gap-4 px-4">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
            {facts.map((f) => (
              <div key={f.label}>
                <dt className="text-muted-foreground">{f.label}</dt>
                <dd className="font-medium tabular-nums" data-testid={f.testId}>
                  {f.value}
                </dd>
              </div>
            ))}
          </dl>

          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{d.description}</dt>
              <dd className="whitespace-pre-line">{issue.description}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{d.driverFixNotes}</dt>
              <dd className="whitespace-pre-line">{issue.driver_fix_notes ?? '—'}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card className="gap-4 py-4">
        <CardHeader className="gap-0 px-4">
          <CardTitle className="text-base font-medium">{d.repairs}</CardTitle>
        </CardHeader>
        <CardContent className="px-4">
          {repairs.length === 0 ? (
            <p className="text-sm text-muted-foreground">{d.repairsEmpty}</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{strings.maintenance.columns.date}</TableHead>
                    <TableHead>{strings.maintenance.columns.type}</TableHead>
                    <TableHead className="text-right">
                      {strings.maintenance.columns.totalCost}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {repairs.map((r) => (
                    <TableRow key={r.id} data-testid="issue-repair-row">
                      <TableCell>
                        <Link
                          href={`/app/maintenance/${r.id}` as Route}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {formatDate(r.date)}
                        </Link>
                      </TableCell>
                      <TableCell>{strings.maintenance.recordTypes[r.record_type]}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEur(r.total_cost)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
