import type { Route } from 'next';
import Link from 'next/link';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { strings } from '@/lib/strings';

import { formatRomeDateTime } from '@/features/alerts/components/format';

import { formatEur, formatKm } from '../format';
import { TIMELINE_CAP, type TimelineEvent } from '../queries';

/**
 * A vehicle's events, newest first (FR-3, FR-8). The SQL decides what each
 * row is; this table turns the enum values into words and links the records
 * that have their own page.
 */

const LABELS: Record<string, string> = {
  ...strings.maintenance.recordTypes,
  ...strings.parts.categories,
  ...strings.issues.severities,
  ...strings.issues.statuses,
  ...strings.documents.docType,
  ...strings.alertLevel,
};

function word(value: string | null): string {
  if (value === null) return '';
  return LABELS[value] ?? value;
}

function describe(e: TimelineEvent): string {
  switch (e.kind) {
    case 'maintenance':
    case 'issue':
      return [word(e.title), word(e.detail)].filter((s) => s !== '').join(' · ');
    case 'refuel':
      return e.detail === null ? '' : `${Number(e.detail).toLocaleString('en-GB')} ${strings.common.litres}`;
    case 'document':
      return word(e.title);
    case 'alert':
      return [e.title ?? '', word(e.detail)].filter((s) => s !== '').join(' · ');
    case 'trip':
      return '';
  }
}

function amount(e: TimelineEvent): string {
  if (e.amount === null) return '';
  return e.kind === 'trip' ? formatKm(e.amount) : formatEur(e.amount);
}

function href(e: TimelineEvent): Route | null {
  if (e.kind === 'maintenance') return `/app/maintenance/${e.ref_id}` as Route;
  if (e.kind === 'issue') return `/app/issues/${e.ref_id}` as Route;
  return null;
}

export function Timeline({ rows }: { rows: TimelineEvent[] }) {
  const t = strings.reports;

  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">{t.vehicle.timelineEmpty}</p>;
  }

  return (
    <>
      {rows.length >= TIMELINE_CAP ? (
        <p className="mb-2 text-xs text-muted-foreground">{t.vehicle.timelineCapped(TIMELINE_CAP)}</p>
      ) : null}
      <Table data-testid="timeline">
        <TableHeader>
          <TableRow>
            <TableHead>{t.timelineColumns.when}</TableHead>
            <TableHead>{t.timelineColumns.kind}</TableHead>
            <TableHead>{t.timelineColumns.detail}</TableHead>
            <TableHead className="text-right">{t.timelineColumns.amount}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((e) => {
            const link = href(e);
            return (
              <TableRow key={`${e.kind}-${e.ref_id}`} data-testid="timeline-row">
                <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                  {formatRomeDateTime(e.at)}
                </TableCell>
                <TableCell className="font-medium">
                  {link === null ? (
                    t.timelineKinds[e.kind]
                  ) : (
                    <Link href={link} className="underline-offset-2 hover:underline">
                      {t.timelineKinds[e.kind]}
                    </Link>
                  )}
                </TableCell>
                <TableCell>{describe(e)}</TableCell>
                <TableCell className="text-right tabular-nums">{amount(e)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </>
  );
}
