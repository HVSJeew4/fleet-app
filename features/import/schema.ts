import { z } from 'zod';

import { normaliseServiceType } from '@/features/service-rules/schema';
import { strings } from '@/lib/strings';

import type { ImportColumn, SheetDef } from './types';

/**
 * One Zod row schema per sheet, built from the registry.
 *
 * Change 010-excel-import-demo-polish / T4. Spec FR-5, EC-2 … EC-5. Design D1.
 *
 * Input is a row of raw SheetJS values (string, number or boolean; the
 * workbook is read with cellDates off, so a date cell is its Excel serial).
 * Output is what fn_import reads: every value as trimmed text, dates as
 * yyyy-mm-dd, list values as their stored value. Blank cells are left out.
 *
 * This side checks shape only. Ranges, duplicates, unknown service types and
 * the history rules are fn_import's (CLAUDE.md rule 3), so the preview and the
 * import can never disagree.
 */

export type ImportRow = { _row: number } & Record<string, string | number>;

const m = strings.import.cell;

const DATE_TEXT = /^(\d{4})-(\d{2})-(\d{2})$/;
const INT_TEXT = /^-?\d{1,12}$/;
const NUM_TEXT = /^-?\d{1,12}(\.\d+)?$/;

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

/** Up to 6 decimals, never exponent form, so fn_import's pattern accepts it. */
function numberText(v: number): string {
  return String(Number(v.toFixed(6)));
}

function isBlank(v: unknown): boolean {
  return v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
}

function asText(v: unknown): string {
  return typeof v === 'number' ? numberText(v) : String(v).trim();
}

function validDate(y: number, mo: number, d: number): boolean {
  const t = new Date(Date.UTC(y, mo - 1, d));
  return y >= 1900 && y <= 2200 && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

const DAY_MS = 86_400_000;
/** Excel's day 0 in the 1900 system; serials from 61 (1900-03-01) count from here. */
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
/** The 1904 system (old Mac workbooks) is 1462 days behind. */
const DAYS_1904 = 1462;

/**
 * An Excel serial or yyyy-mm-dd text, as yyyy-mm-dd. Never guesses dd/mm
 * against mm/dd (EC-3). Serials before 1900-03-01 are refused: Excel counts a
 * 29 February 1900 that never happened, and no fleet record is that old.
 */
export function cellToDate(v: unknown, date1904 = false): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) {
    const days = Math.floor(v) + (date1904 ? DAYS_1904 : 0);
    if (days < 61) return null;
    const t = new Date(EXCEL_EPOCH_MS + days * DAY_MS);
    const y = t.getUTCFullYear();
    return y <= 2200
      ? `${pad(y, 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
      : null;
  }
  if (typeof v === 'string') {
    const t = v.trim();
    const match = DATE_TEXT.exec(t);
    return match && validDate(Number(match[1]), Number(match[2]), Number(match[3]))
      ? t
      : null;
  }
  return null;
}

/** The text form of a cell for one column, or an error message. */
function convert(
  col: ImportColumn,
  v: unknown,
  date1904: boolean,
): { value: string } | { error: string } {
  switch (col.kind) {
    case 'text':
    case 'service_type': {
      const raw = asText(v);
      const text = col.kind === 'service_type' ? normaliseServiceType(raw) : raw;
      if (col.max !== undefined && text.length > col.max) {
        return { error: m.tooLong.replace('{max}', String(col.max)) };
      }
      return { value: text };
    }
    case 'int': {
      if (typeof v === 'number') {
        return Number.isInteger(v) ? { value: String(v) } : { error: m.notWholeNumber };
      }
      const t = asText(v);
      return INT_TEXT.test(t)
        ? { value: String(Number(t)) }
        : { error: m.notWholeNumber };
    }
    case 'number': {
      if (typeof v === 'number') {
        return Number.isFinite(v) ? { value: numberText(v) } : { error: m.notNumber };
      }
      const t = asText(v);
      return NUM_TEXT.test(t) ? { value: numberText(Number(t)) } : { error: m.notNumber };
    }
    case 'date': {
      const d = cellToDate(v, date1904);
      return d === null ? { error: m.notDate } : { value: d };
    }
    case 'list': {
      const t = asText(v).toLowerCase();
      const hit = col.values?.find(
        (x) => x.value.toLowerCase() === t || x.label.toLowerCase() === t,
      );
      return hit
        ? { value: hit.value }
        : {
            error: m.notAllowed.replace(
              '{values}',
              (col.values ?? []).map((x) => x.label).join(', '),
            ),
          };
    }
  }
}

function columnSchema(col: ImportColumn, date1904: boolean) {
  return z.unknown().transform((v, ctx): string | undefined => {
    if (isBlank(v)) {
      if (col.required) ctx.addIssue({ code: 'custom', message: m.required });
      return undefined;
    }
    const out = convert(col, v, date1904);
    if ('error' in out) {
      ctx.addIssue({ code: 'custom', message: out.error });
      return z.NEVER;
    }
    return out.value === '' ? undefined : out.value;
  });
}

/** Row schema for a sheet: input keyed by column key, output ready for fn_import. */
export function rowSchema(sheet: SheetDef, date1904 = false) {
  const fields = z.object(
    Object.fromEntries(sheet.columns.map((c) => [c.key, columnSchema(c, date1904)])),
  );
  // An absent cell is a blank cell: every key is present before the checks run.
  return z.preprocess(
    (v) =>
      typeof v === 'object' && v !== null
        ? { ...Object.fromEntries(sheet.columns.map((c) => [c.key, null])), ...v }
        : v,
    fields,
  );
}

/** True when every cell of a row is blank (EC-2: such rows are ignored). */
export function isBlankRow(cells: readonly unknown[]): boolean {
  return cells.every(isBlank);
}
