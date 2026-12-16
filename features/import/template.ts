import type { Cell } from '@/features/reports/export/cells';
import { writeWorkbook, type XlsxSheet } from '@/features/reports/export/xlsx';
import { strings } from '@/lib/strings';

import { SHEETS } from './registry';
import type { ImportColumn, SheetDef } from './types';

/**
 * The downloadable import template.
 *
 * Change 010-excel-import-demo-polish / T4. Spec FR-3, AC-2. Design D1.
 *
 * Instructions first, then one header-only sheet per registry entry. Every
 * header, format and allowed value comes from the registry, so the template
 * and the parser cannot disagree.
 */

export const TEMPLATE_FILE_NAME = 'fleet-import-template.xlsx';

const ins = strings.import.instructions;

const text = (v: string): Cell => ({ t: 's', v });

function formatOf(col: ImportColumn): string {
  const base = ins.kinds[col.kind].replace('{max}', String(col.max ?? ''));
  if (col.min !== undefined || col.maxValue !== undefined) {
    return `${base}, ${col.min ?? ''}–${col.maxValue ?? ''}`;
  }
  return base;
}

function instructionRows(): Cell[][] {
  const rows: Cell[][] = [[text(ins.title)], [text(ins.intro)], [], ins.header.map(text)];
  for (const sheet of SHEETS) {
    for (const col of sheet.columns) {
      rows.push([
        text(sheet.name),
        text(col.header),
        text(col.required ? ins.required : ins.optional),
        text(formatOf(col)),
        text((col.values ?? []).map((v) => v.label).join(', ')),
        text(col.help ?? ''),
      ]);
    }
  }
  return rows;
}

/** A data sheet: the header row, then any rows given (the sample uses these). */
export function dataSheet(sheet: SheetDef, rows: Cell[][] = []): XlsxSheet {
  return {
    name: sheet.name,
    rows: [sheet.columns.map((c) => text(c.header)), ...rows],
    widths: sheet.columns.map((c) => Math.max(12, c.header.length + 2)),
  };
}

export function instructionsSheet(): XlsxSheet {
  return {
    name: strings.import.sheets.instructions,
    rows: instructionRows(),
    widths: [14, 20, 10, 30, 50, 60],
  };
}

export function buildTemplate(): Buffer {
  return writeWorkbook([instructionsSheet(), ...SHEETS.map((s) => dataSheet(s))]);
}
