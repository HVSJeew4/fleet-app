'use client';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { DriverHistoryRow } from '@/lib/db';
import { formatDate } from '@/lib/utils';
import { strings } from '@/lib/strings';

import { ScreenHeader } from './shared';

/**
 * My history: the driver's last 20 trips from the snapshot.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-16, AC-12.
 *
 * The generated types say every column is a number, but an open trip has no
 * distance and a trip with no refuel has no consumption, so each value is
 * treated as possibly null and shown as "—".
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

export function HistoryScreen({
  history,
  onBack,
}: {
  history: readonly DriverHistoryRow[];
  onBack: () => void;
}) {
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
    </div>
  );
}
