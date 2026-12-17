import Link from 'next/link';
import type { Route } from 'next';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Section } from '@/features/shared/section';
import { strings } from '@/lib/strings';
import { formatDate } from '@/lib/utils';

import { PARTS_PAGE_SIZE, partUsage } from '../queries';
import { formatEur, formatQty } from './format';

/**
 * Which vehicles used a part, newest first.
 *
 * Change 003-parts-stock-ledger / T7. Spec FR-14, BRD FR-PRT-05.
 *
 * `line_total` is read from v_part_usage, never multiplied here.
 */
export async function UsageList({ partId, unit }: { partId: string; unit: string }) {
  const result = await partUsage(partId);

  return (
    <Section
      title={strings.parts.detail.usage}
      result={result}
      limit={PARTS_PAGE_SIZE}
      emptyMessage={strings.parts.detail.usageEmpty}
    >
      {(rows) => (
        <div className="overflow-x-auto">
          <Table data-testid="usage-list">
            <TableHeader>
              <TableRow>
                <TableHead>{strings.parts.usage.date}</TableHead>
                <TableHead>{strings.parts.usage.vehicle}</TableHead>
                <TableHead className="text-right">{strings.parts.usage.quantity}</TableHead>
                <TableHead className="text-right">{strings.parts.usage.unitCost}</TableHead>
                <TableHead className="text-right">{strings.parts.usage.lineTotal}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((u, i) => (
                <TableRow key={u.id ?? i} data-testid="usage-row">
                  <TableCell className="whitespace-nowrap">{formatDate(u.date)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {u.vehicle_id === null ? (
                      (u.registration_no ?? '—')
                    ) : (
                      <Link
                        href={`/app/vehicles/${u.vehicle_id}` as Route}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {u.registration_no ?? '—'}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatQty(u.quantity)} {unit}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatEur(u.unit_cost)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatEur(u.line_total)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Section>
  );
}
