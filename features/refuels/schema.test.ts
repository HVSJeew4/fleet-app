import { describe, expect, it } from 'vitest';

import { refuelSchema } from './schema';

/**
 * Change 005-driver-trips-offline / T4. Spec AC-11, FR-14.
 */

const refuel = (extra: Record<string, unknown> = {}) => ({
  id: '70000000-0000-4000-8000-000000000001',
  trip_id: '60000000-0000-4000-8000-000000000001',
  at: '2026-12-15T10:00:00.000Z',
  odometer_km: 412200,
  litres: 200,
  ...extra,
});

describe('refuelSchema', () => {
  it('accepts a refuel with only the required fields', () => {
    expect(refuelSchema.safeParse(refuel()).success).toBe(true);
  });

  it('accepts cost and location, and null for either', () => {
    expect(refuelSchema.safeParse(refuel({ cost: 310.5, location_text: 'A1 Fiorenzuola' })).success).toBe(true);
    const r = refuelSchema.safeParse(refuel({ cost: null, location_text: null }));
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.cost).toBeUndefined();
      expect(r.data.location_text).toBeUndefined();
    }
  });

  it('refuses 0 litres (AC-11) and more than 2000', () => {
    expect(refuelSchema.safeParse(refuel({ litres: 0 })).success).toBe(false);
    expect(refuelSchema.safeParse(refuel({ litres: 2000 })).success).toBe(true);
    expect(refuelSchema.safeParse(refuel({ litres: 2000.1 })).success).toBe(false);
  });

  it('refuses a negative cost, a fractional odometer and a long location', () => {
    expect(refuelSchema.safeParse(refuel({ cost: -1 })).success).toBe(false);
    expect(refuelSchema.safeParse(refuel({ odometer_km: 10.5 })).success).toBe(false);
    expect(refuelSchema.safeParse(refuel({ location_text: 'x'.repeat(121) })).success).toBe(false);
  });

  it('strips a vehicle_id sent by the client (FR-7)', () => {
    const r = refuelSchema.safeParse(refuel({ vehicle_id: '10000000-0000-4000-8000-00000000a001' }));
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).not.toHaveProperty('vehicle_id');
  });
});
