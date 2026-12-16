import { read, utils, type WorkBook, type WorkSheet } from 'xlsx';

import { strings } from '@/lib/strings';

import { MAX_FILE_BYTES } from './limits';
import { SHEETS } from './registry';
import { isBlankRow, rowSchema, type ImportRow } from './schema';
import { MAX_COLUMNS, MAX_DATA_ROWS, type SheetDef, type SheetKey } from './types';
import { checkZip } from './zip-guard';

/**
 * Turns an uploaded workbook into fn_import's p_sheets, or into the problems
 * that stop it getting that far.
 *
 * Change 010-excel-import-demo-polish / T4. Spec FR-4, FR-5, EC-1 … EC-5.
 * Design D2 steps 2 … 6. Server only: the browser sends the file, nothing else.
 */

export { MAX_FILE_BYTES };

export interface ImportIssue {
  /** Sheet name as the user sees it; null for a file-level problem. */
  sheet: string | null;
  /** Row number as Excel shows it; 0 for a sheet- or file-level problem. */
  row: number;
  /** Column header as the user sees it. */
  column: string | null;
  message: string;
}

export type ImportSheets = Record<SheetKey, ImportRow[]>;

export type ParseResult =
  { ok: true; sheets: ImportSheets; rows: number } | { ok: false; issues: ImportIssue[] };

const p = strings.import.parse;

function fileIssue(message: string): ParseResult {
  return { ok: false, issues: [{ sheet: null, row: 0, column: null, message }] };
}

/** Name and size checks, before a byte is parsed (FR-4). */
export function checkFile(name: string, size: number): string | null {
  if (!name.toLowerCase().endsWith('.xlsx')) return p.notXlsx;
  if (size > MAX_FILE_BYTES) return p.tooLarge;
  return null;
}

function headerKey(v: unknown): string {
  return v === null || v === undefined ? '' : String(v).trim().toLowerCase();
}

function readSheet(
  def: SheetDef,
  ws: WorkSheet,
  date1904: boolean,
  issues: ImportIssue[],
): ImportRow[] {
  const sheetIssue = (message: string) =>
    issues.push({ sheet: def.name, row: 0, column: null, message });

  const ref = ws['!ref'];
  if (ref === undefined) return [];
  const range = utils.decode_range(ref);
  const full = utils.decode_range(ws['!fullref'] ?? ref);

  if (full.e.r - full.s.r > MAX_DATA_ROWS) {
    sheetIssue(p.tooManyRows);
    return [];
  }
  if (full.e.c - full.s.c + 1 > MAX_COLUMNS) {
    sheetIssue(p.tooManyColumns);
    return [];
  }

  const matrix = utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: true,
  });
  const headers = (matrix[0] ?? []).map(headerKey);
  while (headers.length > 0 && headers[headers.length - 1] === '') headers.pop();

  // Columns are found by header, so their order does not matter; every
  // header must be one of the sheet's and every column must be present.
  const expected = def.columns.map((c) => c.header.toLowerCase());
  const missing = def.columns
    .filter((c) => !headers.includes(c.header.toLowerCase()))
    .map((c) => c.header);
  const extra = (matrix[0] ?? [])
    .filter((h, i) => i < headers.length && !expected.includes(headerKey(h)))
    .map((h) => (h === null ? '(blank)' : String(h).trim()));
  if (missing.length > 0)
    sheetIssue(p.missingColumns.replace('{columns}', missing.join(', ')));
  if (extra.length > 0) sheetIssue(p.extraColumns.replace('{columns}', extra.join(', ')));
  if (missing.length > 0 || extra.length > 0) return [];

  const index = new Map(
    def.columns.map((c) => [c.key, headers.indexOf(c.header.toLowerCase())]),
  );
  const header = new Map(def.columns.map((c) => [c.key, c.header]));
  const schema = rowSchema(def, date1904);
  const out: ImportRow[] = [];

  matrix.slice(1).forEach((cells, i) => {
    if (isBlankRow(cells)) return;
    const excelRow = range.s.r + i + 2;
    const input = Object.fromEntries(
      def.columns.map((c) => [c.key, cells[index.get(c.key) ?? -1] ?? null]),
    );
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        issues.push({
          sheet: def.name,
          row: excelRow,
          column: header.get(key) ?? null,
          message: issue.message,
        });
      }
      return;
    }
    const row: ImportRow = { _row: excelRow };
    for (const [k, v] of Object.entries(parsed.data)) if (v !== undefined) row[k] = v;
    out.push(row);
  });
  return out;
}

export function parseWorkbook(bytes: Uint8Array): ParseResult {
  const zip = checkZip(bytes);
  if (!zip.ok) {
    return fileIssue(
      zip.reason === 'too_large'
        ? p.zipTooLarge
        : zip.reason === 'too_many_entries'
          ? p.zipTooManyParts
          : p.unreadable,
    );
  }

  let book: WorkBook;
  try {
    book = read(bytes, {
      type: 'array',
      sheets: SHEETS.map((s) => s.name),
      sheetRows: MAX_DATA_ROWS + 1,
      cellDates: false,
      cellFormula: false,
      cellHTML: false,
      cellText: false,
      cellStyles: false,
      bookVBA: false,
      dense: true,
    });
  } catch {
    return fileIssue(p.unreadable);
  }

  const date1904 = book.Workbook?.WBProps?.date1904 === true;
  const issues: ImportIssue[] = [];
  const sheets = {
    vehicles: [],
    documents: [],
    maintenance: [],
    parts: [],
  } as ImportSheets;

  for (const def of SHEETS) {
    const ws = book.Sheets[def.name];
    if (ws !== undefined) sheets[def.key] = readSheet(def, ws, date1904, issues);
  }

  // History needs the vehicles it belongs to, in the same file (FR-4, FR-8).
  const hasHistory = sheets.documents.length > 0 || sheets.maintenance.length > 0;
  if (book.Sheets[strings.import.sheets.vehicles] === undefined && hasHistory) {
    issues.unshift({ sheet: null, row: 0, column: null, message: p.noVehiclesSheet });
  }

  if (issues.length > 0) return { ok: false, issues };
  const rows = SHEETS.reduce((n, s) => n + sheets[s.key].length, 0);
  return { ok: true, sheets, rows };
}
