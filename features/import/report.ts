import { strings } from '@/lib/strings';

import type { ImportIssue } from './parse';
import { SHEETS } from './registry';
import type { SheetKey } from './types';

/**
 * fn_import's report, and how it reads to a person.
 *
 * Change 010-excel-import-demo-polish / T5. Spec FR-7, FR-13. Design D2, D3.
 *
 * The database speaks in keys and codes ({sheet: 'vehicles', column:
 * 'registration_no', code: 'vehicle_exists'}); the page speaks in the
 * workbook's own sheet names and headers, with a sentence from
 * lib/strings.ts. Nothing here decides whether a row is valid.
 */

/** At most this many problems go back to the page (FR-13). */
export const MAX_SHOWN = 200;

export interface DbIssue {
  sheet: string | null;
  row: number;
  column: string | null;
  code: string;
  detail?: string | number | null;
}

export type SheetCounts = Record<SheetKey, { new: number; skipped: number }>;

export interface DbReport {
  ok: boolean;
  dry_run: boolean;
  run_id: string | null;
  errors: DbIssue[];
  warnings: DbIssue[];
  counts: Partial<SheetCounts>;
}

const codes: Record<string, string> = strings.import.codes;

function sheetDef(key: string | null) {
  return SHEETS.find((s) => s.key === key);
}

function headerOf(sheet: string | null, column: string | null): string | null {
  if (column === null) return null;
  return sheetDef(sheet)?.columns.find((c) => c.key === column)?.header ?? column;
}

function messageOf(issue: DbIssue): string {
  const detail =
    issue.detail === null || issue.detail === undefined ? '' : String(issue.detail);
  switch (issue.code) {
    case 'service_type_unknown':
      return detail === ''
        ? strings.import.codes.service_type_no_rules
        : strings.import.codes.service_type_unknown.replace('{detail}', detail);
    case 'part_exists_skipped': {
      if (detail === '') return strings.import.codes.part_exists_skipped;
      const fields = detail.split(', ').map((k) => headerOf('parts', k) ?? k);
      return strings.import.codes.part_exists_differs.replace(
        '{detail}',
        fields.join(', '),
      );
    }
    default: {
      const template = codes[issue.code];
      return template === undefined
        ? strings.import.codes.unknown.replace('{code}', issue.code)
        : template.replace('{detail}', detail);
    }
  }
}

export function describeIssue(issue: DbIssue): ImportIssue {
  return {
    sheet: sheetDef(issue.sheet)?.name ?? null,
    row: issue.row,
    column: headerOf(issue.sheet, issue.column),
    message: messageOf(issue),
  };
}

/** Counts for every sheet, in registry order, zero where the report has none. */
export function countsOf(counts: Partial<SheetCounts> | undefined): SheetCounts {
  const out = {} as SheetCounts;
  for (const s of SHEETS)
    out[s.key] = {
      new: counts?.[s.key]?.new ?? 0,
      skipped: counts?.[s.key]?.skipped ?? 0,
    };
  return out;
}

/** fn_undo_import's refusal hint, as a sentence. */
export function undoMessage(hint: string | undefined): string | null {
  const map: Record<string, string> = strings.import.undo;
  return hint === undefined ? null : (map[hint] ?? null);
}
