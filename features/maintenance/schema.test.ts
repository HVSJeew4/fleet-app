import { describe, expect, it } from 'vitest';

import {
  maintenanceFromFormData,
  maintenanceSchema,
  parseMaintenanceFilters,
  partsCostDifference,
} from './schema';

/**
 * Change 004-maintenance-records / T4. Spec AC-12, NFR-2.
 *
 * Every case goes through FormData, because that is where the coercion bugs
 * live (learning L6): '' becomes 0 under z.coerce.number().
 */

const VEHICLE = '10000000-0000-4000-8000-00000000a001';
const PART = '30000000-0000-4000-8000-000000000001';
const LINE = '40000000-0000-4000-8000-000000000001';

function fd(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

const repair: Record<string, string> = {
  vehicle_id: VEHICLE,
  issue_id: '',
  record_type: 'repair',
  category: 'brakes',
  service_type: '',
  date: '2026-12-14',
  odometer_km: '412000',
  problem: 'Brake judder',
  work_done: 'Pads replaced',
  fault_codes: '',
  performed_by: 'in_house',
  garage_name: '',
  garage_location: '',
  labour_hours: '',
  labour_cost: '120',
  parts_cost: '57',
  downtime_start: '',
  downtime_end: '',
  notes: '',
  lines: JSON.stringify([{ part_id: PART, quantity: 2, unit_cost: 28.5 }]),
};

const parse = (overrides: Record<string, string> = {}) =>
  maintenanceSchema.safeParse(maintenanceFromFormData(fd({ ...repair, ...overrides })));

function errorPaths(r: ReturnType<typeof parse>): string[] {
  return r.success ? [] : r.error.issues.map((i) => String(i.path[0]));
}

describe('maintenanceSchema (AC-12)', () => {
  it('parses a full repair with one line', () => {
    const r = parse();
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.odometer_km).toBe(412000);
    expect(r.data.labour_cost).toBe(120);
    expect(r.data.lines).toEqual([{ part_id: PART, quantity: 2, unit_cost: 28.5 }]);
    expect(r.data.id).toBeUndefined();
  });

  it('turns blank optional fields into null, so an edit can clear them', () => {
    const r = parse();
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.issue_id).toBeNull();
    expect(r.data.service_type).toBeNull();
    expect(r.data.fault_codes).toBeNull();
    expect(r.data.labour_hours).toBeNull();
    expect(r.data.downtime_start).toBeNull();
    expect(r.data.notes).toBeNull();
  });

  it.each(['odometer_km', 'labour_cost', 'parts_cost'])(
    'rejects a blank %s rather than reading it as 0',
    (field) => {
      const r = parse({ [field]: '' });
      expect(r.success).toBe(false);
      expect(errorPaths(r)).toContain(field);
    }
  );

  it('accepts a zero labour cost typed in', () => {
    const r = parse({ labour_cost: '0' });
    expect(r.success && r.data.labour_cost).toBe(0);
  });

  it('requires a service type for a service', () => {
    const r = parse({ record_type: 'service', service_type: '  ' });
    expect(r.success).toBe(false);
    expect(errorPaths(r)).toEqual(['service_type']);
    expect(parse({ record_type: 'service', service_type: 'Oil change' }).success).toBe(true);
  });

  it('refuses downtime that ends before it starts', () => {
    const r = parse({ downtime_start: '2026-12-14T10:00', downtime_end: '2026-12-14T09:59' });
    expect(r.success).toBe(false);
    expect(errorPaths(r)).toEqual(['downtime_end']);
    expect(
      parse({ downtime_start: '2026-12-14T10:00', downtime_end: '2026-12-15T08:00' }).success
    ).toBe(true);
  });

  it('parses the lines JSON and rejects a quantity of 0', () => {
    const r = parse({ lines: JSON.stringify([{ part_id: PART, quantity: 0, unit_cost: 1 }]) });
    expect(r.success).toBe(false);
    expect(errorPaths(r)).toEqual(['lines']);
  });

  it('rejects a negative unit cost and keeps a line id', () => {
    expect(
      parse({ lines: JSON.stringify([{ part_id: PART, quantity: 1, unit_cost: -1 }]) }).success
    ).toBe(false);
    const r = parse({
      lines: JSON.stringify([{ id: LINE, part_id: PART, quantity: 1, unit_cost: 3 }]),
    });
    expect(r.success && r.data.lines[0]?.id).toBe(LINE);
  });

  it('turns unreadable lines JSON into a lines error, not a throw', () => {
    const r = parse({ lines: '[{not json' });
    expect(r.success).toBe(false);
    expect(errorPaths(r)).toEqual(['lines']);
  });

  it('treats a missing lines field as no lines (EC-1)', () => {
    const f = fd(repair);
    f.delete('lines');
    const r = maintenanceSchema.safeParse(maintenanceFromFormData(f));
    expect(r.success && r.data.lines).toEqual([]);
  });

  it('rejects an unknown record type, category or performer', () => {
    expect(parse({ record_type: 'inspection' }).success).toBe(false);
    expect(parse({ category: 'wheels' }).success).toBe(false);
    expect(parse({ performed_by: 'friend' }).success).toBe(false);
  });

  it('rejects a fractional or negative odometer', () => {
    expect(parse({ odometer_km: '1.5' }).success).toBe(false);
    expect(parse({ odometer_km: '-1' }).success).toBe(false);
  });
});

describe('partsCostDifference (FR-6)', () => {
  it('is parts cost minus the lines total, to 2 dp', () => {
    expect(partsCostDifference(57, [{ quantity: 2, unit_cost: 28.5 }])).toBe(0);
    expect(
      partsCostDifference(10, [
        { quantity: 3, unit_cost: 0.1 },
        { quantity: 1, unit_cost: 0.2 },
      ])
    ).toBe(9.5);
    expect(partsCostDifference(0, [{ quantity: 1, unit_cost: 12.3449 }])).toBe(-12.34);
    expect(partsCostDifference(40, [])).toBe(40);
  });
});

describe('parseMaintenanceFilters (FR-1)', () => {
  it('parses every filter', () => {
    expect(
      parseMaintenanceFilters({
        vehicle: VEHICLE,
        from: '2026-01-01',
        to: '2026-12-31',
        category: 'engine',
        type: 'service',
        min: '10',
        max: '500.5',
        page: '3',
      })
    ).toEqual({
      vehicle: VEHICLE,
      from: '2026-01-01',
      to: '2026-12-31',
      category: 'engine',
      type: 'service',
      min: 10,
      max: 500.5,
      page: 3,
    });
  });

  it('drops invalid values instead of throwing, and defaults the page to 1', () => {
    expect(
      parseMaintenanceFilters({
        vehicle: 'not-a-uuid',
        from: '31/12/2026',
        category: 'wheels',
        type: 'inspection',
        min: '-5',
        max: 'abc',
        page: '0',
      })
    ).toEqual({ page: 1 });
  });

  it('takes the first of repeated params and ignores blanks', () => {
    expect(parseMaintenanceFilters({ type: ['repair', 'service'], min: '', page: undefined })).toEqual(
      { type: 'repair', page: 1 }
    );
  });
});
