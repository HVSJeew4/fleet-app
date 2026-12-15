import { describe, expect, it } from 'vitest';

import { DEFAULT_THRESHOLDS } from '@/lib/domain/thresholds';

import { changedThresholds, thresholdsSchema } from './schema';

const valid = {
  upcomingKm: '2000',
  upcomingDays: '30',
  documentUpcomingDays: '30',
  staleTripDays: '7',
  fuelAnomalyPct: '20',
  fuelAnomalyWindowDays: '90',
};

describe('thresholdsSchema (AC-11)', () => {
  it('accepts the defaults', () => {
    expect(thresholdsSchema.parse(valid)).toEqual(DEFAULT_THRESHOLDS);
  });

  it.each([
    ['upcomingKm', '0'],
    ['upcomingKm', '-5'],
    ['upcomingKm', '100001'],
    ['upcomingDays', '366'],
    ['fuelAnomalyPct', '501'],
    ['staleTripDays', '2.5'],
    ['documentUpcomingDays', ''],
  ])('refuses %s = %s', (field, value) => {
    const r = thresholdsSchema.safeParse({ ...valid, [field]: value });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.path[0]).toBe(field);
  });
});

describe('changedThresholds', () => {
  it('returns only the changed settings rows', () => {
    expect(changedThresholds(DEFAULT_THRESHOLDS, { ...DEFAULT_THRESHOLDS, upcomingKm: 5000 })).toEqual([
      { key: 'alert.upcoming_km', value: 5000 },
    ]);
    expect(changedThresholds(DEFAULT_THRESHOLDS, DEFAULT_THRESHOLDS)).toEqual([]);
  });
});
