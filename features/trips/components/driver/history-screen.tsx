'use client';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { DriverIssue } from '@/features/trips/types';
import type { DriverHistoryRow, IssueSeverity } from '@/lib/db';
import { cn, formatDate } from '@/lib/utils';
import { strings } from '@/lib/strings';
import type { OutboxItem, OutboxState } from '@/offline/outbox-core';

import { ScreenHeader, SEVERITY_TONE } from './shared';

/**
 * My history: the driver's last 20 trips from the snapshot.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-16, AC-12.
 *
 * The generated types say every column is a number, but an open trip has no
 * distance and a trip with no refuel has no consumption, so each value is
 * treated as possibly null and shown as "—".
 *
 * Change 006-issue-reporting / T5, spec FR-8: My issues, under the trips. The
 * snapshot's issues plus any `issue` item on the phone that the snapshot does
 * not show yet, those first, labelled with their sync state ("Saved on
 * phone" until sent).
 */

const DASH = '—';

function km(value: number | null): string {
  return value === null ? DASH : value.toLocaleString('en-GB', { maximumFractionDigits: 0 });
}

function litres(value: number | null): string {
  return value === null ? DASH : value.toLocaleString('en-GB', { maximumFractionDigits: 2 });
}

function per100(value: number | null): string {
  return value === null
    ? DASH
    : value.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const SYNC_LABEL: Record<OutboxState, string> = {
  pending: strings.driver.syncSavedOnPhone,
  sending: strings.driver.syncSending,
  synced: strings.driver.syncSynced,
  failed: strings.driver.syncFailed,
};

interface IssueLine {
  id: string;
  reportedAt: string;
  severity: IssueSeverity;
  /** The server status, or `outbox` while the snapshot does not have it yet. */
  status: DriverIssue['status'] | 'outbox';
  statusLabel: string;
  description: string;
}

function issueLines(issues: readonly DriverIssue[], items: readonly OutboxItem[]): IssueLine[] {
  const onServer = new Set(issues.map((i) => i.id));
  const local: IssueLine[] = [];
  for (const item of items) {
    if (item.kind !== 'issue' || onServer.has(item.payload.id)) continue;
    local.push({
      id: item.payload.id,
      reportedAt: item.payload.reported_at,
      severity: item.payload.severity,
      status: 'outbox',
      statusLabel: SYNC_LABEL[item.state],
      description: item.payload.description,
    });
  }
  local.sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
  return [
    ...local,
    ...issues.map((i) => ({
      id: i.id,
      reportedAt: i.reported_at,
      severity: i.severity,
      status: i.status,
      statusLabel: strings.driver.issueStatuses[i.status],
      description: i.description,
    })),
  ];
}

export function HistoryScreen({
  history,
  issues,
  items,
  onBack,
}: {
  history: readonly DriverHistoryRow[];
  issues: readonly DriverIssue[];
  items: readonly OutboxItem[];
  onBack: () => void;
}) {
  const lines = issueLines(issues, items);
  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader title={strings.driver.myHistory} onBack={onBack} />
      {history.length === 0 ? (
        <p className="text-sm text-muted-foreground">{strings.driver.historyEmpty}</p>
      ) : (
        <Table className="text-xs [&_td]:px-1.5 [&_th]:px-1.5">
          <TableHeader>
            <TableRow>
              <TableHead>{strings.driver.historyDate}</TableHead>
              <TableHead>{strings.driver.historyVehicle}</TableHead>
              <TableHead className="text-right">{strings.driver.historyDistance}</TableHead>
              <TableHead className="text-right">{strings.driver.historyLitres}</TableHead>
              <TableHead className="text-right">{strings.driver.historyL100}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {history.map((h) => (
              <TableRow key={h.trip_id} data-testid="history-row" data-trip-id={h.trip_id}>
                <TableCell className="whitespace-normal">
                  {formatDate(h.start_at)}
                  {h.status === 'open' ? (
                    <span className="block text-xs text-muted-foreground">
                      {strings.driver.historyOpen}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="font-medium">{h.registration_no}</TableCell>
                <TableCell className="text-right tabular-nums" data-testid="history-distance">
                  {km(h.distance_km)}
                </TableCell>
                <TableCell className="text-right tabular-nums" data-testid="history-litres">
                  {litres(h.litres_refuelled)}
                </TableCell>
                <TableCell className="text-right tabular-nums" data-testid="history-l100">
                  {per100(h.litres_per_100km)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <section aria-labelledby="my-issues-heading" className="flex flex-col gap-2">
        <h2 id="my-issues-heading" className="text-base font-semibold">
          {strings.driver.myIssues}
        </h2>
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">{strings.driver.myIssuesEmpty}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
            {lines.map((line) => (
              <li
                key={line.id}
                className="flex flex-col gap-1 p-3 text-sm"
                data-testid="my-issue-row"
                data-status={line.status}
                data-severity={line.severity}
              >
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">{formatDate(line.reportedAt)}</span>
                  <span
                    className={cn(
                      'rounded-md px-2 py-0.5 text-xs font-medium',
                      SEVERITY_TONE[line.severity]
                    )}
                  >
                    {strings.driver.issueSeverities[line.severity]}
                  </span>
                  <span className="ml-auto text-xs font-medium" data-testid="my-issue-status">
                    {line.statusLabel}
                  </span>
                </div>
                <p className="truncate">{line.description}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
