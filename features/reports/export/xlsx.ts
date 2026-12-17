import { utils, write, type CellObject, type WorkSheet } from 'xlsx';

import { escapeFormula, romeWallTime, type Cell } from './cells';

/**
 * XLSX for a report (spec FR-12). Design D8.
 *
 * Writing only. Change 010 moved `xlsx` to SheetJS 0.20.3 from the CDN, which
 * fixes the parsing advisories of 0.18.5, because the import now parses
 * (features/import/parse.ts).
 *
 * Dates are written as Excel serial numbers with a date format rather than as
 * JS Dates: the library converts a Date using the server's local time zone,
 * and the serial is exact whatever the server's zone is. A timestamp's serial
 * is its Rome wall time, which is what the Fleet Manager reads.
 */

const DAY_MS = 86_400_000;
/** Days from 1899-12-30 (Excel's day 0) to 1970-01-01. */
const EPOCH_OFFSET = 25569;

const DATE_FORMAT = 'yyyy-mm-dd';
const STAMP_FORMAT = 'yyyy-mm-dd hh:mm';

export function excelSerial(utcMs: number): number {
  return utcMs / DAY_MS + EPOCH_OFFSET;
}

function toCell(cell: Cell): CellObject | null {
  if (cell === null) return null;
  switch (cell.t) {
    case 'n':
      return Number.isFinite(cell.v) ? { t: 'n', v: cell.v } : null;
    case 'd': {
      const ms = Date.UTC(Number(cell.v.slice(0, 4)), Number(cell.v.slice(5, 7)) - 1, Number(cell.v.slice(8, 10)));
      return Number.isNaN(ms) ? { t: 's', v: cell.v } : { t: 'n', v: excelSerial(ms), z: DATE_FORMAT };
    }
    case 'dt': {
      const w = romeWallTime(cell.v);
      if (w === null) return null;
      return { t: 'n', v: excelSerial(Date.UTC(w[0], w[1] - 1, w[2], w[3], w[4])), z: STAMP_FORMAT };
    }
    case 's':
      return { t: 's', v: escapeFormula(cell.v) };
  }
}

/** Sheet names: at most 31 characters, none of []:*?/\ */
function sheetName(name: string): string {
  return name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31).trim() || 'Report';
}

export interface XlsxSheet {
  name: string;
  rows: Cell[][];
  /** Column widths in characters. */
  widths?: number[];
}

function toWorksheet(rows: Cell[][], widths?: number[]): WorkSheet {
  const sheet: WorkSheet = {};
  let lastCol = 0;

  rows.forEach((row, r) => {
    row.forEach((cell, c) => {
      const obj = toCell(cell);
      if (obj !== null) sheet[utils.encode_cell({ r, c })] = obj;
      lastCol = Math.max(lastCol, c);
    });
  });
  sheet['!ref'] = utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(rows.length - 1, 0), c: lastCol } });
  if (widths !== undefined) sheet['!cols'] = widths.map((wch) => ({ wch }));
  return sheet;
}

/** A workbook with several sheets, in order (change 010: the import template). */
export function writeWorkbook(sheets: readonly XlsxSheet[]): Buffer {
  const book = utils.book_new();
  for (const s of sheets) utils.book_append_sheet(book, toWorksheet(s.rows, s.widths), sheetName(s.name));
  return write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export function writeXlsx(name: string, rows: Cell[][]): Buffer {
  return writeWorkbook([{ name, rows }]);
}
