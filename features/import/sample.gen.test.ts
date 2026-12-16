import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { parseWorkbook, type ImportSheets } from './parse';
import {
  applyPrefix,
  buildSampleWorkbook,
  SAMPLE_PREFIX,
  type SampleFixture,
} from './sample';

/**
 * The sample workbook: generator and drift check.
 *
 * Change 010 / T4. Spec FR-15. Design D9.
 *
 * `npm run sample:import` sets WRITE_IMPORT_SAMPLE=1 and this writes
 * docs/samples/import-sample.xlsx from the JSON fixture. On a normal run it
 * parses the committed file and fails if it no longer matches the fixture.
 */

const dir = join(process.cwd(), 'docs/samples');
const fixture = JSON.parse(
  readFileSync(join(dir, 'import-sample.json'), 'utf8'),
) as SampleFixture;
const xlsxPath = join(dir, 'import-sample.xlsx');

/** What the parser must return for the fixture: text values, no row numbers. */
function expected(prefix: string): SampleFixture {
  const f = applyPrefix(fixture, prefix);
  return Object.fromEntries(
    Object.entries(f).map(([k, rows]) => [
      k,
      rows.map((row) =>
        Object.fromEntries(Object.entries(row).map(([c, v]) => [c, String(v)])),
      ),
    ]),
  ) as SampleFixture;
}

function withoutRow(sheets: ImportSheets): SampleFixture {
  return Object.fromEntries(
    Object.entries(sheets).map(([k, rows]) => [
      k,
      rows.map(({ _row, ...rest }) => (void _row, rest)),
    ]),
  ) as SampleFixture;
}

describe('import sample', () => {
  if (process.env.WRITE_IMPORT_SAMPLE === '1') {
    it('writes docs/samples/import-sample.xlsx', () => {
      writeFileSync(xlsxPath, buildSampleWorkbook(fixture));
    });
  }

  it('round-trips through the parser with a prefix', () => {
    const r = parseWorkbook(
      new Uint8Array(buildSampleWorkbook(fixture, 'SAMPLE-ab12cd-')),
    );
    expect(r.ok ? withoutRow(r.sheets) : r.issues).toEqual(expected('SAMPLE-ab12cd-'));
  });

  it('keeps the existing part number unprefixed, so it is skipped', () => {
    const parts = applyPrefix(fixture, 'X-').parts.map((p) => p.part_no);
    expect(parts).toEqual(['X-FLT-01', 'X-BLB-01', 'DEMO-TYR-315']);
  });

  it('the committed workbook matches the fixture', () => {
    const r = parseWorkbook(new Uint8Array(readFileSync(xlsxPath)));
    expect(r.ok ? withoutRow(r.sheets) : r.issues, 'run npm run sample:import').toEqual(
      expected(SAMPLE_PREFIX),
    );
  });
});
