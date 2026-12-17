import type { Cell } from '@/features/reports/export/cells';
import { writeWorkbook } from '@/features/reports/export/xlsx';
import { serviceTypeLabel } from '@/lib/domain/service-type';

import { SHEETS } from './registry';
import { dataSheet, instructionsSheet } from './template';
import type { ImportColumn, SheetKey } from './types';

/**
 * The sample import workbook, built from docs/samples/import-sample.json.
 *
 * Change 010-excel-import-demo-polish / T4. Spec FR-15, FR-20. Design D9.
 *
 * Used by the generator (`npm run sample:import`), its drift check, and the
 * e2e import, which passes a unique prefix so repeated runs never collide.
 * Every text value starting "SAMPLE-" takes the prefix instead; anything else
 * (the one deliberately existing part number) is left as it is.
 */

export type SampleFixture = Record<SheetKey, Record<string, string | number>[]>;

export const SAMPLE_PREFIX = 'SAMPLE-';

function withPrefix(v: string | number, prefix: string): string | number {
  return typeof v === 'string' && v.startsWith(SAMPLE_PREFIX)
    ? prefix + v.slice(SAMPLE_PREFIX.length)
    : v;
}

/**
 * List columns and service types are written as labels ("Engine oil"), so the
 * parser's label matching and the service type normaliser are exercised.
 */
function cellOf(col: ImportColumn, v: string | number | undefined): Cell {
  if (v === undefined || v === '') return null;
  switch (col.kind) {
    case 'int':
    case 'number':
      return { t: 'n', v: Number(v) };
    case 'date':
      return { t: 'd', v: String(v) };
    case 'list':
      return { t: 's', v: col.values?.find((x) => x.value === v)?.label ?? String(v) };
    case 'service_type':
      return { t: 's', v: serviceTypeLabel(String(v)) };
    default:
      return { t: 's', v: String(v) };
  }
}

/** The fixture with the prefix applied: what parsing the sample must give back. */
export function applyPrefix(fixture: SampleFixture, prefix: string): SampleFixture {
  const out = {} as SampleFixture;
  for (const s of SHEETS) {
    out[s.key] = fixture[s.key].map((row) =>
      Object.fromEntries(Object.entries(row).map(([k, v]) => [k, withPrefix(v, prefix)])),
    );
  }
  return out;
}

export function buildSampleWorkbook(
  fixture: SampleFixture,
  prefix = SAMPLE_PREFIX,
): Buffer {
  const data = applyPrefix(fixture, prefix);
  return writeWorkbook([
    instructionsSheet(),
    ...SHEETS.map((s) =>
      dataSheet(
        s,
        data[s.key].map((row) => s.columns.map((c) => cellOf(c, row[c.key]))),
      ),
    ),
  ]);
}
