import { describe, expect, it } from 'vitest';

import { FUTURE_PRESETS, presetRange, rangeFromParams, rangeQuery, romeToday } from './schema';

/** Change 008-dashboards-reports / T4. Spec FR-4, AC-10. */

const TODAY = '2026-12-16';
const VEHICLE = '3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b';

describe('presetRange', () => {
  it('resolves every preset to whole months ending today', () => {
    expect(presetRange('this_month', TODAY)).toEqual({ from: '2026-12-01', to: TODAY });
    expect(presetRange('last_3_months', TODAY)).toEqual({ from: '2026-10-01', to: TODAY });
    expect(presetRange('last_12_months', TODAY)).toEqual({ from: '2026-01-01', to: TODAY });
    expect(presetRange('year_to_date', TODAY)).toEqual({ from: '2026-01-01', to: TODAY });
  });

  it('crosses a year boundary', () => {
    expect(presetRange('last_12_months', '2026-03-31')).toEqual({ from: '2025-04-01', to: '2026-03-31' });
    expect(presetRange('last_3_months', '2026-01-15')).toEqual({ from: '2025-11-01', to: '2026-01-15' });
  });
});

describe('rangeFromParams', () => {
  it('defaults to the last 12 months', () => {
    expect(rangeFromParams({}, TODAY)).toEqual({
      from: '2026-01-01',
      to: TODAY,
      preset: 'last_12_months',
    });
  });

  it('keeps a valid custom range and recognises presets from their dates', () => {
    expect(rangeFromParams({ from: '2026-02-03', to: '2026-04-05' }, TODAY)).toEqual({
      from: '2026-02-03',
      to: '2026-04-05',
      preset: 'custom',
    });
    expect(rangeFromParams({ from: '2026-12-01', to: TODAY }, TODAY).preset).toBe('this_month');
  });

  it('accepts a one-day range', () => {
    expect(rangeFromParams({ from: '2026-05-05', to: '2026-05-05' }, TODAY).from).toBe('2026-05-05');
  });

  it.each([
    ['reversed', { from: '2026-05-01', to: '2026-04-01' }],
    ['impossible date', { from: '2026-02-31', to: '2026-04-01' }],
    ['not a date', { from: 'yesterday', to: '2026-04-01' }],
    ['only one end', { from: '2026-02-01' }],
    ['longer than five years', { from: '2020-01-01', to: '2026-01-10' }],
  ])('falls back to the default for a %s range', (_label, params) => {
    const r = rangeFromParams(params, TODAY);
    expect(r).toMatchObject({ from: '2026-01-01', to: TODAY, preset: 'last_12_months' });
  });

  it('keeps a valid vehicle id and drops an invalid one', () => {
    expect(rangeFromParams({ vehicle: VEHICLE }, TODAY).vehicle).toBe(VEHICLE);
    expect(rangeFromParams({ vehicle: 'DEMO-004' }, TODAY)).not.toHaveProperty('vehicle');
  });

  it('takes the first of a repeated parameter', () => {
    expect(rangeFromParams({ from: ['2026-02-01', 'x'], to: '2026-03-01' }, TODAY).from).toBe('2026-02-01');
  });
});

describe('rangeQuery', () => {
  it('writes from, to and the vehicle when present', () => {
    expect(rangeQuery({ from: '2026-01-01', to: '2026-02-01' })).toBe('from=2026-01-01&to=2026-02-01');
    expect(rangeQuery({ from: '2026-01-01', to: '2026-02-01', vehicle: VEHICLE })).toBe(
      `from=2026-01-01&to=2026-02-01&vehicle=${VEHICLE}`
    );
  });
});

describe('romeToday', () => {
  it('uses the Rome calendar day, not UTC', () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Rome (UTC+1 in winter).
    expect(romeToday(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
    expect(romeToday(new Date('2026-06-30T21:30:00Z'))).toBe('2026-06-30');
  });
});

// Change 009-list-reports-export / T3. Spec FR-5, AC-6.
describe('future presets (expiry calendar)', () => {
  it('resolves next 30, 90 and 180 days from today', () => {
    expect(presetRange('next_30_days', TODAY)).toEqual({ from: TODAY, to: '2027-01-15' });
    expect(presetRange('next_90_days', TODAY)).toEqual({ from: TODAY, to: '2027-03-16' });
    expect(presetRange('next_180_days', TODAY)).toEqual({ from: TODAY, to: '2027-06-14' });
  });

  it('defaults to the next 90 days when asked, and recognises the future presets', () => {
    const r = rangeFromParams({}, TODAY, 'next_90_days', FUTURE_PRESETS);
    expect(r).toEqual({ from: TODAY, to: '2027-03-16', preset: 'next_90_days' });
    expect(rangeFromParams({ from: TODAY, to: '2027-01-15' }, TODAY, 'next_90_days', FUTURE_PRESETS).preset).toBe(
      'next_30_days'
    );
    // A past preset's dates are custom on a page that offers only future presets.
    expect(rangeFromParams({ from: '2026-12-01', to: TODAY }, TODAY, 'next_90_days', FUTURE_PRESETS).preset).toBe(
      'custom'
    );
  });

  it('keeps the 008 behaviour when no default is given', () => {
    expect(rangeFromParams({}, TODAY).preset).toBe('last_12_months');
  });
});
