import { escapeFormula, formatRomeStamp, type Cell } from './cells';

/**
 * CSV for a report (spec FR-11). Design D8, D9.
 *
 * UTF-8 with a BOM so Excel reads accents; comma, CRLF and RFC 4180 quoting.
 * Numbers are plain (no grouping, '.' decimals) so other tools can read them.
 * Italian Excel expects ';' — the XLSX file is the path for Excel users (D9).
 */

const BOM = '﻿';
const NEEDS_QUOTES = /[",\r\n]/;

function field(cell: Cell): string {
  if (cell === null) return '';
  switch (cell.t) {
    case 'n':
      return Number.isFinite(cell.v) ? String(cell.v) : '';
    case 'd':
      return cell.v;
    case 'dt':
      return formatRomeStamp(cell.v);
    case 's': {
      const text = escapeFormula(cell.v);
      return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    }
  }
}

export function writeCsv(rows: Cell[][]): string {
  return BOM + rows.map((row) => row.map(field).join(',')).join('\r\n') + '\r\n';
}
