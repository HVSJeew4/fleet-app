import { describe, expect, it } from 'vitest';
import { read, utils } from 'xlsx';

import type { Cell } from './cells';
import { excelSerial, writeXlsx } from './xlsx';

/**
 * Change 009-list-reports-export / T3. Spec FR-12, AC-8.
 *
 * Reads our own output back to check it. This is the only place the `xlsx`
 * parser runs, and only on a file this code just wrote (design, Risks).
 */

function roundTrip(rows: Cell[][], name = 'Maintenance') {
  const book = read(writeXlsx(name, rows), { type: 'buffer', cellNF: true });
  const sheetName = book.SheetNames[0] ?? '';
  const sheet = book.Sheets[sheetName];
  if (sheet === undefined) throw new Error('no sheet');
  return { sheetName, sheet };
}

describe('writeXlsx', () => {
  const rows: Cell[][] = [
    [{ t: 's', v: 'Date' }, { t: 's', v: 'Note' }, { t: 's', v: 'Cost' }, { t: 's', v: 'At' }],
    [{ t: 'd', v: '2026-03-01' }, { t: 's', v: '=HYPERLINK("x")' }, { t: 'n', v: 150.5 }, { t: 'dt', v: '2026-07-01T22:30:00Z' }],
    [{ t: 's', v: 'Total' }, null, { t: 'n', v: 150.5 }, null],
  ];

  it('keeps the header row, the sheet name and the totals row', () => {
    const { sheetName, sheet } = roundTrip(rows);
    expect(sheetName).toBe('Maintenance');
    const aoa = utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true });
    expect(aoa[0]).toEqual(['Date', 'Note', 'Cost', 'At']);
    expect(aoa[2]?.[0]).toBe('Total');
    expect(aoa[2]?.[2]).toBe(150.5);
  });

  it('writes numbers as numbers and dates as formatted date serials', () => {
    const { sheet } = roundTrip(rows);
    expect(sheet.C2).toMatchObject({ t: 'n', v: 150.5 });
    expect(sheet.A2?.t).toBe('n');
    expect(sheet.A2?.v).toBe(excelSerial(Date.UTC(2026, 2, 1)));
    expect(String(sheet.A2?.z)).toContain('yy');
    // 22:30 UTC on 1 July is 00:30 on 2 July in Rome.
    expect(sheet.D2?.v).toBeCloseTo(excelSerial(Date.UTC(2026, 6, 2, 0, 30)), 6);
    expect(String(sheet.D2?.z)).toContain('hh');
  });

  it('neutralises a formula in a text cell', () => {
    const { sheet } = roundTrip(rows);
    expect(sheet.B2).toMatchObject({ t: 's', v: '\'=HYPERLINK("x")' });
    expect(sheet.B2?.f).toBeUndefined();
  });

  it('cleans a sheet name Excel would refuse', () => {
    expect(roundTrip([[{ t: 's', v: 'x' }]], 'Parts/usage: [2026] and a very long tail').sheetName).toBe(
      'Parts usage   2026  and a very'
    );
  });
});
