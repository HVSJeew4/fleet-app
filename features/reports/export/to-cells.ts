import { serviceTypeLabel } from '@/lib/domain/service-type';
import { strings } from '@/lib/strings';

import type { ColumnKind, ReportColumn, ReportDefinition, ReportRow } from '../definitions/types';
import type { Cell } from './cells';

/**
 * A report's rows as the cell matrix both writers take (spec FR-10).
 * Design D8.
 *
 * Header row, data rows, then a "Total" row when the report has totals.
 * Enum values become their display labels, service type keys their
 * readable label (change 010, design D7), booleans Yes/No. Numbers stay
 * numbers and dates stay dates — the writers decide how each is spelled.
 */

const NUMERIC: ReadonlySet<ColumnKind> = new Set([
  'eur',
  'eurPerLitre',
  'km',
  'l100',
  'litres',
  'qty',
  'count',
  'days',
]);

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function cellFor(column: ReportColumn, value: unknown): Cell {
  if (value === null || value === undefined) return null;
  if (NUMERIC.has(column.kind)) {
    const n = toNumber(value);
    return n === null ? null : { t: 'n', v: n };
  }
  switch (column.kind) {
    case 'date':
      return { t: 'd', v: String(value).slice(0, 10) };
    case 'datetime':
      return { t: 'dt', v: String(value) };
    case 'bool':
      return { t: 's', v: value === true ? strings.reports.list.yes : strings.reports.list.no };
    case 'enum':
      return { t: 's', v: column.labels?.[String(value)] ?? String(value) };
    case 'service_type':
      return { t: 's', v: column.labels?.[String(value)] ?? serviceTypeLabel(String(value)) };
    default:
      return { t: 's', v: String(value) };
  }
}

export function toCells(def: ReportDefinition, rows: readonly ReportRow[]): Cell[][] {
  const header: Cell[] = def.columns.map((c) => ({ t: 's', v: c.header }));
  const body = rows.map((row) => def.columns.map((c) => cellFor(c, row[c.key])));

  if (def.totals.length === 0) return [header, ...body];

  const firstRow = rows[0];
  const totals: Cell[] = def.columns.map((c, i) => {
    const total = def.totals.find((t) => t.column === c.key);
    if (total !== undefined && firstRow !== undefined) return cellFor(c, firstRow[total.field]);
    return i === 0 ? { t: 's', v: strings.reports.list.total } : null;
  });
  return [header, ...body, totals];
}
