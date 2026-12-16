import { describe, expect, it } from 'vitest';

import { strings } from '@/lib/strings';

import { cellToDate, isBlankRow, rowSchema } from './schema';
import { documentsSheet } from './sheets/documents';
import { maintenanceSheet } from './sheets/maintenance';
import { vehiclesSheet } from './sheets/vehicles';

/** Change 010 / T4. Spec FR-5, EC-2 … EC-5. */

const vehicle = {
  registration_no: ' GA-101 ',
  make: 'Iveco',
  model: 'S-Way',
  vehicle_type: 'tractor',
  fuel_type: 'diesel',
  current_odometer_km: 412500,
};

function errors(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  return Object.fromEntries(
    (result.error?.issues ?? []).map((i) => [String(i.path[0]), i.message]),
  );
}

describe('cellToDate', () => {
  it('reads Excel serials in the 1900 system', () => {
    expect(cellToDate(46022)).toBe('2025-12-31');
    expect(cellToDate(61)).toBe('1900-03-01');
    expect(cellToDate(46022.75)).toBe('2025-12-31'); // a time of day is dropped
  });

  it('reads Excel serials in the 1904 system', () => {
    expect(cellToDate(44560, true)).toBe('2025-12-31');
  });

  it('accepts yyyy-mm-dd text and refuses impossible dates', () => {
    expect(cellToDate(' 2026-03-31 ')).toBe('2026-03-31');
    expect(cellToDate('2026-02-30')).toBeNull();
  });

  it('never guesses day-first or month-first text (EC-3)', () => {
    expect(cellToDate('31/03/2026')).toBeNull();
    expect(cellToDate('03/04/2026')).toBeNull();
  });

  it('refuses serials before March 1900', () => {
    expect(cellToDate(60)).toBeNull();
    expect(cellToDate(1)).toBeNull();
  });
});

describe('rowSchema', () => {
  const vehicles = rowSchema(vehiclesSheet);

  it('trims text and leaves blank optional cells out (EC-4)', () => {
    const r = vehicles.safeParse({ ...vehicle, vin: '   ', notes: null });
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({
      registration_no: 'GA-101',
      current_odometer_km: '412500',
    });
    expect(r.data?.vin).toBeUndefined();
  });

  it('reports a missing required cell', () => {
    const r = vehicles.safeParse({ ...vehicle, make: '' });
    expect(errors(r)).toEqual({ make: strings.import.cell.required });
  });

  it('refuses text over the column length instead of cutting it (EC-4)', () => {
    const r = vehicles.safeParse({ ...vehicle, registration_no: 'X'.repeat(33) });
    expect(errors(r).registration_no).toBe(
      strings.import.cell.tooLong.replace('{max}', '32'),
    );
  });

  it('accepts numbers as numbers or numeric text', () => {
    const r = vehicles.safeParse({
      ...vehicle,
      year: '2021',
      tank_capacity_l: 800.5,
      current_odometer_km: '1000',
    });
    expect(r.data).toMatchObject({
      year: '2021',
      tank_capacity_l: '800.5',
      current_odometer_km: '1000',
    });
  });

  it('writes floats without binary noise or exponents', () => {
    const r = vehicles.safeParse({ ...vehicle, tank_capacity_l: 0.1 + 0.2 });
    expect(r.data?.tank_capacity_l).toBe('0.3');
  });

  it('refuses a fraction in a whole-number column and text in a number column', () => {
    const r = vehicles.safeParse({ ...vehicle, year: 2021.5, tank_capacity_l: '12,5' });
    expect(errors(r)).toEqual({
      year: strings.import.cell.notWholeNumber,
      tank_capacity_l: strings.import.cell.notNumber,
    });
  });

  it('takes a date as a serial or as yyyy-mm-dd text', () => {
    expect(
      vehicles.safeParse({ ...vehicle, purchase_date: 44270 }).data?.purchase_date,
    ).toBe('2021-03-15');
    expect(
      vehicles.safeParse({ ...vehicle, purchase_date: '2021-03-15' }).data?.purchase_date,
    ).toBe('2021-03-15');
    expect(
      errors(vehicles.safeParse({ ...vehicle, purchase_date: '15/03/2021' })),
    ).toEqual({
      purchase_date: strings.import.cell.notDate,
    });
  });

  it('stores text that starts with = as typed (EC-5)', () => {
    expect(vehicles.safeParse({ ...vehicle, notes: '=SUM(A1)' }).data?.notes).toBe(
      '=SUM(A1)',
    );
  });

  it('matches list cells by label or value, any case, and stores the value', () => {
    const docs = rowSchema(documentsSheet);
    expect(
      docs.safeParse({ registration_no: 'A', doc_type: 'ROAD TAX' }).data?.doc_type,
    ).toBe('road_tax');
    expect(
      docs.safeParse({ registration_no: 'A', doc_type: 'road_tax' }).data?.doc_type,
    ).toBe('road_tax');
    const bad = errors(docs.safeParse({ registration_no: 'A', doc_type: 'Tax' }));
    expect(bad.doc_type).toContain('Road tax');
  });

  it('normalises service types to their key', () => {
    const m = rowSchema(maintenanceSheet);
    const r = m.safeParse({
      registration_no: 'A',
      date: '2026-01-01',
      odometer_km: 1,
      record_type: 'Service',
      category: 'Engine',
      service_type: ' Engine oil ',
      performed_by: 'External garage',
    });
    expect(r.data).toMatchObject({
      record_type: 'service',
      category: 'engine',
      service_type: 'engine_oil',
      performed_by: 'external',
    });
  });
});

describe('isBlankRow', () => {
  it('is true only when every cell is blank (EC-2)', () => {
    expect(isBlankRow([null, '', '  '])).toBe(true);
    expect(isBlankRow([null, 'x'])).toBe(false);
    expect(isBlankRow([0])).toBe(false);
  });
});
