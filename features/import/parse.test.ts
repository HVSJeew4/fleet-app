import { describe, expect, it } from 'vitest';
import { read, utils, write, type WorkSheet } from 'xlsx';

import { strings } from '@/lib/strings';

import { checkFile, MAX_FILE_BYTES, parseWorkbook } from './parse';
import { SHEETS } from './registry';
import { vehiclesSheet } from './sheets/vehicles';
import { buildTemplate, TEMPLATE_FILE_NAME } from './template';

/** Change 010 / T4. Spec FR-3, FR-4, FR-5, AC-2, EC-1 … EC-5. */

const s = strings.import;
const vHeaders = vehiclesSheet.columns.map((c) => c.header);

function book(sheets: Record<string, WorkSheet>): Uint8Array {
  const wb = utils.book_new();
  for (const [name, ws] of Object.entries(sheets)) utils.book_append_sheet(wb, ws, name);
  return new Uint8Array(write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
}

const vehicleRow = [
  'GA101',
  'Iveco',
  'S-Way',
  'tractor',
  'diesel',
  2021,
  null,
  null,
  800,
  null,
  412500,
  null,
];

describe('template (FR-3, AC-2)', () => {
  const wb = read(buildTemplate(), { type: 'buffer' });

  it('has Instructions then the four data sheets', () => {
    expect(TEMPLATE_FILE_NAME).toBe('fleet-import-template.xlsx');
    expect(wb.SheetNames).toEqual([s.sheets.instructions, ...SHEETS.map((x) => x.name)]);
  });

  it('has a header row only on each data sheet, equal to the registry', () => {
    for (const def of SHEETS) {
      const rows = utils.sheet_to_json<unknown[]>(wb.Sheets[def.name] as WorkSheet, {
        header: 1,
      });
      expect(rows).toEqual([def.columns.map((c) => c.header)]);
    }
  });

  it('lists every document type and part category label in Instructions', () => {
    const text = JSON.stringify(
      utils.sheet_to_json(wb.Sheets[s.sheets.instructions] as WorkSheet, { header: 1 }),
    );
    for (const label of Object.values(strings.documents.docType))
      expect(text).toContain(label);
    for (const label of Object.values(strings.parts.categories))
      expect(text).toContain(label);
    expect(text).toContain(s.instructions.required);
  });

  it('parses back to nothing (EC-1)', () => {
    const r = parseWorkbook(new Uint8Array(buildTemplate()));
    expect(r).toEqual({
      ok: true,
      rows: 0,
      sheets: { vehicles: [], documents: [], maintenance: [], parts: [] },
    });
  });
});

describe('checkFile (FR-4)', () => {
  it('refuses other types and large files before parsing', () => {
    expect(checkFile('fleet.xlsx', 1000)).toBeNull();
    expect(checkFile('FLEET.XLSX', MAX_FILE_BYTES)).toBeNull();
    expect(checkFile('fleet.xls', 1000)).toBe(s.parse.notXlsx);
    expect(checkFile('fleet.csv', 1000)).toBe(s.parse.notXlsx);
    expect(checkFile('fleet.xlsx', MAX_FILE_BYTES + 1)).toBe(s.parse.tooLarge);
  });
});

describe('parseWorkbook', () => {
  it('reads rows with their Excel row numbers and skips blank rows (EC-2)', () => {
    const ws = utils.aoa_to_sheet([
      vHeaders,
      vehicleRow,
      [],
      ['GA102', 'Scania', 'R 450', 'tractor', 'diesel'],
    ]);
    const r = parseWorkbook(book({ [s.sheets.vehicles]: ws }));
    expect(r.ok).toBe(false); // second vehicle has no odometer
    if (r.ok) return;
    expect(r.issues).toEqual([
      {
        sheet: s.sheets.vehicles,
        row: 4,
        column: s.columns.vehicles.current_odometer_km,
        message: s.cell.required,
      },
    ]);
  });

  it('returns typed rows for a good sheet', () => {
    const ws = utils.aoa_to_sheet([vHeaders, vehicleRow]);
    const r = parseWorkbook(book({ [s.sheets.vehicles]: ws }));
    expect(r).toMatchObject({ ok: true, rows: 1 });
    if (!r.ok) return;
    expect(r.sheets.vehicles).toEqual([
      {
        _row: 2,
        registration_no: 'GA101',
        make: 'Iveco',
        model: 'S-Way',
        vehicle_type: 'tractor',
        fuel_type: 'diesel',
        year: '2021',
        tank_capacity_l: '800',
        current_odometer_km: '412500',
      },
    ]);
  });

  it('finds columns by header, in any order and any case', () => {
    const order = [...vHeaders.keys()].reverse();
    const ws = utils.aoa_to_sheet([
      order.map((i) => vHeaders[i]?.toUpperCase()),
      order.map((i) => vehicleRow[i]),
    ]);
    const r = parseWorkbook(book({ [s.sheets.vehicles]: ws }));
    expect(r.ok && r.sheets.vehicles[0]?.registration_no).toBe('GA101');
  });

  it('names missing and unknown columns', () => {
    const ws = utils.aoa_to_sheet([[...vHeaders.filter((h) => h !== 'VIN'), 'Colour']]);
    const r = parseWorkbook(book({ [s.sheets.vehicles]: ws }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.issues.map((i) => i.message)).toEqual([
      s.parse.missingColumns.replace('{columns}', 'VIN'),
      s.parse.extraColumns.replace('{columns}', 'Colour'),
    ]);
  });

  it('reads a real date cell and a formula as its cached value (EC-3, EC-5)', () => {
    const ws = utils.aoa_to_sheet([vHeaders, vehicleRow]);
    ws['J2'] = { t: 'n', v: 44270, z: 'dd/mm/yyyy' };
    ws['K2'] = { t: 'n', v: 1000, f: 'SUM(500,500)' };
    const r = parseWorkbook(book({ [s.sheets.vehicles]: ws }));
    expect(r.ok && r.sheets.vehicles[0]).toMatchObject({
      purchase_date: '2021-03-15',
      current_odometer_km: '1000',
    });
  });

  it('refuses a sheet over the row cap', () => {
    const rows = Array.from({ length: 2001 }, (_, i) => [
      `R${i}`,
      'M',
      'M',
      'tractor',
      'diesel',
      null,
      null,
      null,
      null,
      null,
      1,
    ]);
    const r = parseWorkbook(
      book({ [s.sheets.vehicles]: utils.aoa_to_sheet([vHeaders, ...rows]) }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.issues).toEqual([
      { sheet: s.sheets.vehicles, row: 0, column: null, message: s.parse.tooManyRows },
    ]);
  });

  it('accepts exactly 2,000 rows', () => {
    const rows = Array.from({ length: 2000 }, (_, i) => [
      `R${i}`,
      'M',
      'M',
      'tractor',
      'diesel',
      null,
      null,
      null,
      null,
      null,
      1,
    ]);
    const r = parseWorkbook(
      book({ [s.sheets.vehicles]: utils.aoa_to_sheet([vHeaders, ...rows]) }),
    );
    expect(r).toMatchObject({ ok: true, rows: 2000 });
  });

  it('refuses more than 40 columns', () => {
    const ws = utils.aoa_to_sheet([vHeaders]);
    ws['AP1'] = { t: 's', v: 'x' };
    ws['!ref'] = 'A1:AP1';
    const r = parseWorkbook(book({ [s.sheets.vehicles]: ws }));
    expect(!r.ok && r.issues[0]?.message).toBe(s.parse.tooManyColumns);
  });

  it('refuses history without a Vehicles sheet (FR-4)', () => {
    const docs = SHEETS.find((x) => x.key === 'documents');
    const ws = utils.aoa_to_sheet([
      docs?.columns.map((c) => c.header) ?? [],
      ['GA101', 'Insurance'],
    ]);
    const r = parseWorkbook(book({ [s.sheets.documents]: ws }));
    expect(!r.ok && r.issues[0]?.message).toBe(s.parse.noVehiclesSheet);
  });

  it('ignores sheets that are not in the template', () => {
    const r = parseWorkbook(book({ Notes: utils.aoa_to_sheet([['anything']]) }));
    expect(r).toMatchObject({ ok: true, rows: 0 });
  });

  it('refuses a file that is not a workbook', () => {
    const r = parseWorkbook(new TextEncoder().encode('not a zip'));
    expect(!r.ok && r.issues[0]?.message).toBe(s.parse.unreadable);
  });
});
