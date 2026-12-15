import { describe, expect, it } from 'vitest';

import { CHECK_ITEMS, endTripSchema, fieldErrorsFrom, startTripSchema } from './schema';

/**
 * Change 005-driver-trips-offline / T4. Spec AC-11, FR-13, FR-15.
 *
 * Payloads are plain objects, as the outbox stores them.
 */

const TRIP = '60000000-0000-4000-8000-000000000001';
const VEHICLE = '10000000-0000-4000-8000-00000000a001';

const allOk = () => CHECK_ITEMS.map((item) => ({ item, result: 'ok' as const }));

const start = (extra: Record<string, unknown> = {}) => ({
  id: TRIP,
  vehicle_id: VEHICLE,
  start_at: '2026-12-15T07:30:00.000Z',
  start_odometer_km: 412000,
  start_fuel_level: 300,
  tank_capacity_l: 400,
  checks: allOk(),
  ...extra,
});

describe('startTripSchema', () => {
  it('accepts a full start with all five checks', () => {
    expect(startTripSchema.safeParse(start()).success).toBe(true);
  });

  it('refuses start fuel above the tank capacity (AC-11)', () => {
    const r = startTripSchema.safeParse(start({ start_fuel_level: 401 }));
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrorsFrom(r.error)).toHaveProperty('start_fuel_level');
  });

  it('allows fuel equal to capacity, and any fuel when the capacity is unknown', () => {
    expect(startTripSchema.safeParse(start({ start_fuel_level: 400 })).success).toBe(true);
    expect(
      startTripSchema.safeParse(start({ start_fuel_level: 900, tank_capacity_l: null })).success
    ).toBe(true);
    expect(
      startTripSchema.safeParse(start({ start_fuel_level: 900, tank_capacity_l: undefined })).success
    ).toBe(true);
  });

  it('refuses a check comment over 500 characters (AC-11)', () => {
    const checks = allOk().map((c, i) =>
      i === 3 ? { item: c.item, result: 'not_ok' as const, comment: 'x'.repeat(501) } : c
    );
    const r = startTripSchema.safeParse(start({ checks }));
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrorsFrom(r.error)).toHaveProperty(['checks.3.comment']);
  });

  it('accepts a 500-character comment and treats a blank comment as none', () => {
    const checks = allOk().map((c, i) =>
      i === 0 ? { ...c, result: 'not_ok' as const, comment: 'x'.repeat(500) } : { ...c, comment: '  ' }
    );
    const r = startTripSchema.safeParse(start({ checks }));
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.checks[1]?.comment).toBeUndefined();
  });

  it('refuses missing, duplicated or unknown check items', () => {
    expect(startTripSchema.safeParse(start({ checks: allOk().slice(0, 4) })).success).toBe(false);
    const dup = allOk();
    dup[4] = { item: 'tyres', result: 'ok' };
    expect(startTripSchema.safeParse(start({ checks: dup })).success).toBe(false);
    const unknown = allOk().map((c, i) => (i === 0 ? { ...c, item: 'horn' } : c));
    expect(startTripSchema.safeParse(start({ checks: unknown })).success).toBe(false);
  });

  it('refuses a fractional or negative odometer, negative fuel and a bad timestamp', () => {
    expect(startTripSchema.safeParse(start({ start_odometer_km: 1.5 })).success).toBe(false);
    expect(startTripSchema.safeParse(start({ start_odometer_km: -1 })).success).toBe(false);
    expect(startTripSchema.safeParse(start({ start_fuel_level: -1 })).success).toBe(false);
    expect(startTripSchema.safeParse(start({ start_at: '2026-12-15' })).success).toBe(false);
  });

  it('does not coerce strings: the outbox sends numbers', () => {
    expect(startTripSchema.safeParse(start({ start_odometer_km: '412000' })).success).toBe(false);
  });
});

describe('endTripSchema', () => {
  const end = (extra: Record<string, unknown> = {}) => ({
    trip_id: TRIP,
    end_at: '2026-12-15T18:00:00.000Z',
    end_odometer_km: 412450,
    end_fuel_level: 100,
    ...extra,
  });

  it('accepts an end with or without remarks', () => {
    expect(endTripSchema.safeParse(end()).success).toBe(true);
    expect(endTripSchema.safeParse(end({ remarks: 'All fine' })).success).toBe(true);
    expect(endTripSchema.safeParse(end({ remarks: null })).success).toBe(true);
  });

  it('refuses remarks over 1000 characters and negative fuel', () => {
    expect(endTripSchema.safeParse(end({ remarks: 'x'.repeat(1001) })).success).toBe(false);
    expect(endTripSchema.safeParse(end({ end_fuel_level: -0.1 })).success).toBe(false);
  });

  it('allows an end reading below the start: the database flags it (EC-6)', () => {
    expect(endTripSchema.safeParse(end({ end_odometer_km: 1 })).success).toBe(true);
  });
});
