import { describe, expect, it } from 'vitest';

import {
  addMonths,
  computeServiceDue,
  daysBetween,
  resolveRules,
  type ServiceBaseline,
  type ServiceRule,
} from './service-due';
import { DEFAULT_THRESHOLDS } from './thresholds';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

const OIL: ServiceRule = {
  serviceType: 'engine_oil',
  intervalKm: 30_000,
  intervalMonths: 12,
};

/** A vehicle serviced on 1 Jan 2026 at 100,000 km. */
const baseline = (overrides: Partial<ServiceBaseline> = {}): ServiceBaseline => ({
  lastDoneDate: utc('2026-01-01'),
  lastDoneKm: 100_000,
  purchaseDate: utc('2024-06-01'),
  currentKm: 100_000,
  ...overrides,
});

describe('date helpers', () => {
  it('counts whole days, signed', () => {
    expect(daysBetween(utc('2026-01-01'), utc('2026-01-31'))).toBe(30);
    expect(daysBetween(utc('2026-01-31'), utc('2026-01-01'))).toBe(-30);
    expect(daysBetween(utc('2026-01-01'), utc('2026-01-01'))).toBe(0);
  });

  it('is not perturbed by the time of day', () => {
    const morning = new Date('2026-01-01T06:00:00.000Z');
    const evening = new Date('2026-01-02T23:00:00.000Z');
    expect(daysBetween(morning, evening)).toBe(1);
  });

  it('clamps to the end of a shorter month, as Postgres make_interval does', () => {
    // 31 January + 1 month is 28 February, not 3 March.
    expect(addMonths(utc('2026-01-31'), 1).toISOString()).toBe(
      '2026-02-28T00:00:00.000Z',
    );
  });

  it('handles a leap year', () => {
    expect(addMonths(utc('2028-01-31'), 1).toISOString()).toBe(
      '2028-02-29T00:00:00.000Z',
    );
  });

  it('crosses a year boundary', () => {
    expect(addMonths(utc('2026-01-01'), 12).toISOString()).toBe(
      '2027-01-01T00:00:00.000Z',
    );
  });
});

// AC-14 enumerates the cases this block must cover.
describe('computeServiceDue', () => {
  it('is ok when both dimensions are comfortably away', () => {
    const due = computeServiceDue(OIL, baseline(), utc('2026-02-01'));
    expect(due.level).toBe('ok');
    expect(due.nextDueKm).toBe(130_000);
    expect(due.nextDueDate?.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(due.kmRemaining).toBe(30_000);
    expect(due.hasBaseline).toBe(true);
  });

  it('AC-14: the km interval is reached first', () => {
    // 128,500 km is within 2,000 km of the 130,000 due point; the date is far off.
    const due = computeServiceDue(
      OIL,
      baseline({ currentKm: 128_500 }),
      utc('2026-03-01'),
    );
    expect(due.level).toBe('upcoming');
    expect(due.kmRemaining).toBe(1_500);
    expect(due.daysRemaining).toBeGreaterThan(DEFAULT_THRESHOLDS.upcomingDays);
  });

  it('AC-14: the month interval is reached first', () => {
    // 20 days before the anniversary, with barely any distance driven.
    const due = computeServiceDue(
      OIL,
      baseline({ currentKm: 100_500 }),
      utc('2026-12-12'),
    );
    expect(due.level).toBe('upcoming');
    expect(due.daysRemaining).toBe(20);
    expect(due.kmRemaining).toBe(29_500);
  });

  it('AC-14: both fall due on the same day', () => {
    const due = computeServiceDue(
      OIL,
      baseline({ currentKm: 130_000 }),
      utc('2027-01-01'),
    );
    expect(due.level).toBe('due');
    expect(due.kmRemaining).toBe(0);
    expect(due.daysRemaining).toBe(0);
  });

  it('is due exactly on the odometer reading, not a kilometre later', () => {
    const due = computeServiceDue(
      OIL,
      baseline({ currentKm: 130_000 }),
      utc('2026-06-01'),
    );
    expect(due.level).toBe('due');
  });

  it('is overdue one kilometre past the due point', () => {
    const due = computeServiceDue(
      OIL,
      baseline({ currentKm: 130_001 }),
      utc('2026-06-01'),
    );
    expect(due.level).toBe('overdue');
    expect(due.kmRemaining).toBe(-1);
  });

  it('is overdue the day after the due date', () => {
    const due = computeServiceDue(
      OIL,
      baseline({ currentKm: 100_100 }),
      utc('2027-01-02'),
    );
    expect(due.level).toBe('overdue');
    expect(due.daysRemaining).toBe(-1);
  });

  it('takes the worse of the two dimensions ("whichever comes first")', () => {
    // Overdue by date, perfectly fine by distance.
    const due = computeServiceDue(
      OIL,
      baseline({ currentKm: 100_100 }),
      utc('2027-06-01'),
    );
    expect(due.level).toBe('overdue');
  });

  it('AC-14: never serviced falls back to the purchase baseline (EC-03)', () => {
    const due = computeServiceDue(
      OIL,
      baseline({ lastDoneDate: null, lastDoneKm: null, currentKm: 29_000 }),
      utc('2024-07-01'),
    );
    expect(due.hasBaseline).toBe(true);
    // Measured from odometer 0, not from the vehicle's current reading.
    expect(due.nextDueKm).toBe(30_000);
    expect(due.nextDueDate?.toISOString()).toBe('2025-06-01T00:00:00.000Z');
    expect(due.level).toBe('upcoming');
  });

  it('AC-14: never serviced and no purchase date reports no baseline (EC-03)', () => {
    const due = computeServiceDue(
      { serviceType: 'annual', intervalKm: null, intervalMonths: 12 },
      baseline({ lastDoneDate: null, lastDoneKm: null, purchaseDate: null }),
      utc('2026-06-01'),
    );
    expect(due.hasBaseline).toBe(false);
    expect(due.level).toBe('ok');
    expect(due.nextDueDate).toBeNull();
  });

  it('AC-14: the odometer has not moved since the last service', () => {
    const due = computeServiceDue(OIL, baseline(), utc('2026-01-01'));
    expect(due.kmRemaining).toBe(30_000);
    expect(due.level).toBe('ok');
  });

  it('AC-14: a km-only rule is judged on distance alone (EC-04)', () => {
    const due = computeServiceDue(
      { serviceType: 'tyre_rotation', intervalKm: 20_000, intervalMonths: null },
      baseline({ currentKm: 119_000 }),
      // Years later: with no month interval, the date must not make it overdue.
      utc('2030-01-01'),
    );
    expect(due.nextDueDate).toBeNull();
    expect(due.daysRemaining).toBeNull();
    expect(due.level).toBe('upcoming');
  });

  it('AC-14: a months-only rule is judged on time alone (EC-04)', () => {
    const due = computeServiceDue(
      { serviceType: 'inspection', intervalKm: null, intervalMonths: 12 },
      baseline({ currentKm: 999_999 }),
      utc('2026-06-01'),
    );
    expect(due.nextDueKm).toBeNull();
    expect(due.kmRemaining).toBeNull();
    expect(due.level).toBe('ok');
  });

  it('AC-14: a rule with no interval at all schedules nothing (EC-04)', () => {
    const due = computeServiceDue(
      { serviceType: 'nothing', intervalKm: null, intervalMonths: null },
      baseline(),
      utc('2030-01-01'),
    );
    expect(due.hasBaseline).toBe(false);
    expect(due.level).toBe('ok');
  });

  it('AC-14: a zero interval schedules nothing rather than being always due', () => {
    const due = computeServiceDue(
      { serviceType: 'broken_rule', intervalKm: 0, intervalMonths: 0 },
      baseline(),
      utc('2026-06-01'),
    );
    expect(due.nextDueKm).toBeNull();
    expect(due.nextDueDate).toBeNull();
    expect(due.level).toBe('ok');
  });

  it('honours a configured threshold instead of the default', () => {
    const tight = { ...DEFAULT_THRESHOLDS, upcomingKm: 500 };
    const at = baseline({ currentKm: 128_500 });
    expect(computeServiceDue(OIL, at, utc('2026-03-01')).level).toBe('upcoming');
    expect(computeServiceDue(OIL, at, utc('2026-03-01'), tight).level).toBe('ok');
  });
});

describe('resolveRules', () => {
  it('a vehicle-level rule overrides a type-level one (EC-06)', () => {
    const resolved = resolveRules([
      { ...OIL, vehicleId: null, intervalKm: 30_000 },
      { ...OIL, vehicleId: 'v1', intervalKm: 20_000 },
    ]);
    expect(resolved).toHaveLength(1);
    expect(resolved[0]?.intervalKm).toBe(20_000);
  });

  it('overrides regardless of the order they arrive in', () => {
    const resolved = resolveRules([
      { ...OIL, vehicleId: 'v1', intervalKm: 20_000 },
      { ...OIL, vehicleId: null, intervalKm: 30_000 },
    ]);
    expect(resolved[0]?.intervalKm).toBe(20_000);
  });

  it('keeps rules for different service types side by side', () => {
    const resolved = resolveRules([
      { ...OIL, vehicleId: null },
      { serviceType: 'brakes', intervalKm: 50_000, intervalMonths: null, vehicleId: null },
    ]);
    expect(resolved).toHaveLength(2);
  });
});
