import { describe, expect, it } from 'vitest';

import {
  vehicleActiveSchema,
  vehicleFromFormData,
  vehicleSchema,
} from './schema';

/**
 * Change 002-vehicles-documents-detail / T7.
 *
 * The schema runs in two places — the browser and the server action — so these
 * are the tests for both. What matters most is the coercion: every value
 * arrives from a FormData as a string, including the ones that are meant to be
 * numbers, dates, or nothing at all.
 */

const valid = {
  registration_no: 'ab 123 cd',
  make: 'Iveco',
  model: 'S-Way',
  vehicle_type: 'tractor',
  fuel_type: 'diesel',
  current_odometer_km: '125000',
};

describe('vehicleSchema', () => {
  it('accepts the minimum a vehicle needs', () => {
    const parsed = vehicleSchema.parse(valid);
    expect(parsed.make).toBe('Iveco');
    expect(parsed.current_odometer_km).toBe(125000);
  });

  it('upper-cases the registration number', () => {
    expect(vehicleSchema.parse(valid).registration_no).toBe('AB 123 CD');
  });

  it('trims surrounding whitespace', () => {
    const parsed = vehicleSchema.parse({ ...valid, make: '  Scania  ' });
    expect(parsed.make).toBe('Scania');
  });

  it.each([
    ['registration_no', ''],
    ['make', ''],
    ['model', ''],
    ['vehicle_type', ''],
    ['fuel_type', ''],
  ])('refuses a blank %s', (field, value) => {
    const result = vehicleSchema.safeParse({ ...valid, [field]: value });
    expect(result.success).toBe(false);
  });

  // The column is `check (current_odometer_km >= 0)`. Catching it here means a
  // person sees a sentence rather than a constraint violation.
  it('refuses a negative odometer reading', () => {
    const result = vehicleSchema.safeParse({ ...valid, current_odometer_km: '-1' });
    expect(result.success).toBe(false);
  });

  it('refuses a fractional odometer reading', () => {
    const result = vehicleSchema.safeParse({ ...valid, current_odometer_km: '100.5' });
    expect(result.success).toBe(false);
  });

  it('requires an odometer reading, because zero is a reading and blank is not', () => {
    const result = vehicleSchema.safeParse({ ...valid, current_odometer_km: '' });
    expect(result.success).toBe(false);
  });

  it('accepts zero kilometres', () => {
    const parsed = vehicleSchema.parse({ ...valid, current_odometer_km: '0' });
    expect(parsed.current_odometer_km).toBe(0);
  });

  // An untouched optional input posts '', not nothing at all. Writing that to
  // the column would store an empty string where the schema means "unknown".
  it.each(['vin', 'engine_no', 'notes'] as const)(
    'turns a blank %s into undefined rather than an empty string',
    (field) => {
      const parsed = vehicleSchema.parse({ ...valid, [field]: '' });
      expect(parsed[field]).toBeUndefined();
    }
  );

  it('turns a blank year into undefined rather than zero', () => {
    const parsed = vehicleSchema.parse({ ...valid, year: '' });
    expect(parsed.year).toBeUndefined();
  });

  it('turns a blank tank capacity into undefined rather than zero', () => {
    const parsed = vehicleSchema.parse({ ...valid, tank_capacity_l: '' });
    expect(parsed.tank_capacity_l).toBeUndefined();
  });

  it('turns a blank purchase date into undefined', () => {
    const parsed = vehicleSchema.parse({ ...valid, purchase_date: '' });
    expect(parsed.purchase_date).toBeUndefined();
  });

  it('parses a year that was given', () => {
    expect(vehicleSchema.parse({ ...valid, year: '2021' }).year).toBe(2021);
  });

  it.each(['1949', '2101'])('refuses the implausible year %s', (year) => {
    expect(vehicleSchema.safeParse({ ...valid, year }).success).toBe(false);
  });

  it('refuses a tank capacity of zero', () => {
    const result = vehicleSchema.safeParse({ ...valid, tank_capacity_l: '0' });
    expect(result.success).toBe(false);
  });

  it('refuses a purchase date that is not a date', () => {
    const result = vehicleSchema.safeParse({ ...valid, purchase_date: '12/06/2021' });
    expect(result.success).toBe(false);
  });

  it('accepts an ISO purchase date', () => {
    const parsed = vehicleSchema.parse({ ...valid, purchase_date: '2021-06-12' });
    expect(parsed.purchase_date).toBe('2021-06-12');
  });

  // Status is set by triggers on trip open, breakdown and service
  // (CLAUDE.md rule 3). It is not a field of this form, and a caller who posts
  // one must not be able to smuggle it through.
  it('ignores a status field posted alongside the form', () => {
    const parsed = vehicleSchema.parse({ ...valid, status: 'broken_down' });
    expect(parsed).not.toHaveProperty('status');
  });
});

describe('vehicleActiveSchema', () => {
  it('reads active=true', () => {
    const parsed = vehicleActiveSchema.parse({
      id: '00000000-0000-0000-0000-00000000a001',
      active: 'true',
    });
    expect(parsed.active).toBe(true);
  });

  // Boolean('false') is true. A coercing schema here would have turned every
  // deactivation into a reactivation, and the form would have looked fine.
  it('reads active=false as false', () => {
    const parsed = vehicleActiveSchema.parse({
      id: '00000000-0000-0000-0000-00000000a001',
      active: 'false',
    });
    expect(parsed.active).toBe(false);
  });

  it('refuses anything that is not true or false', () => {
    const result = vehicleActiveSchema.safeParse({
      id: '00000000-0000-0000-0000-00000000a001',
      active: 'maybe',
    });
    expect(result.success).toBe(false);
  });

  it('refuses an id that is not a uuid', () => {
    const result = vehicleActiveSchema.safeParse({ id: 'nope', active: 'true' });
    expect(result.success).toBe(false);
  });
});

describe('vehicleFromFormData', () => {
  it('reads every field the schema expects', () => {
    const form = new FormData();
    for (const [k, v] of Object.entries(valid)) form.set(k, v);

    const parsed = vehicleSchema.safeParse(vehicleFromFormData(form));
    expect(parsed.success).toBe(true);
  });

  it('does not carry across a field the form does not own', () => {
    const form = new FormData();
    for (const [k, v] of Object.entries(valid)) form.set(k, v);
    form.set('status', 'broken_down');

    expect(vehicleFromFormData(form)).not.toHaveProperty('status');
  });
});
