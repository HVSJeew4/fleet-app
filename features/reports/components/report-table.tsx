import type { Route } from 'next';
import Link from 'next/link';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { serviceTypeLabel } from '@/lib/domain/service-type';
import { strings } from '@/lib/strings';
import { cn } from '@/lib/utils';

import { formatRomeDateTime } from '@/features/alerts/components/format';
import { formatEur as formatEurCents, formatQty } from '@/features/parts/components/format';

import type { ColumnKind, ReportColumn, ReportDefinition, ReportRow } from '../definitions/types';
import { formatCount, formatDate, formatDays, formatKm, formatL100 } from '../format';

/**
 * A list report's page of rows (spec FR-4, FR-6, FR-7). Design D6.
 *
 * Formats only: every figure, including the totals row, came from the
 * report's SQL function. Null is "—". Money keeps its cents here, because a
 * list is read line by line, unlike a dashboard tile.
 */

const RIGHT: ReadonlySet<ColumnKind> = new Set(['eur', 'eurPerLitre', 'km', 'l100', 'litres', 'qty', 'count', 'days']);

function num(value: unknown): number | null {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return null;
}

export function formatCell(column: ReportColumn, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  switch (column.kind) {
    case 'date':
      return formatDate(String(value).slice(0, 10));
    case 'datetime':
      return formatRomeDateTime(String(value));
    case 'bool':
      return value === true ? strings.reports.list.yes : strings.reports.list.no;
    case 'enum':
      return column.labels?.[String(value)] ?? String(value);
    case 'service_type':
      return column.labels?.[String(value)] ?? (serviceTypeLabel(String(value)) || '—');
    case 'eur':
      return formatEurCents(num(value));
    case 'eurPerLitre': {
      const n = num(value);
      return n === null ? '—' : `${strings.common.currency}${n.toFixed(3)}`;
    }
    case 'km':
      return formatKm(num(value));
    case 'l100':
      return formatL100(num(value));
    case 'litres': {
      const n = num(value);
      return n === null ? '—' : `${formatQty(n)} ${strings.common.litres}`;
    }
    case 'qty':
      return formatQty(num(value));
    case 'count':
      return formatCount(num(value));
    case 'days':
      return formatDays(num(value));
    case 'text':
      return String(value);
  }
}

export function ReportTable({ def, rows }: { def: ReportDefinition; rows: ReportRow[] }) {
  const firstRow = rows[0];

  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <Table data-testid="report-table">
        <TableHeader>
          <TableRow>
            {def.columns.map((c) => (
              <TableHead
                key={c.key}
                className={cn('whitespace-nowrap', RIGHT.has(c.kind) && 'text-right')}
                data-testid="report-header"
              >
                {c.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, i) => (
            <TableRow key={`${String(row.id ?? row.ref_id ?? '')}-${i}`} data-testid="report-row">
              {def.columns.map((c) => {
                const text = formatCell(c, row[c.key]);
                const href = c.href?.(row) ?? null;
                return (
                  <TableCell
                    key={c.key}
                    className={cn(
                      'max-w-72 truncate',
                      RIGHT.has(c.kind) && 'text-right tabular-nums',
                      (c.kind === 'date' || c.kind === 'datetime') && 'whitespace-nowrap tabular-nums'
                    )}
                    title={c.kind === 'text' ? text : undefined}
                  >
                    {href !== null && text !== '—' ? (
                      <Link href={href as Route} className="underline-offset-2 hover:underline">
                        {text}
                      </Link>
                    ) : (
                      text
                    )}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
          {def.totals.length > 0 && firstRow !== undefined ? (
            <TableRow className="bg-muted/50 font-medium" data-testid="report-totals">
              {def.columns.map((c, i) => {
                const total = def.totals.find((t) => t.column === c.key);
                return (
                  <TableCell key={c.key} className={cn(RIGHT.has(c.kind) && 'text-right tabular-nums')}>
                    {total !== undefined
                      ? formatCell(c, firstRow[total.field])
                      : i === 0
                        ? strings.reports.list.total
                        : ''}
                  </TableCell>
                );
              })}
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </div>
  );
}
