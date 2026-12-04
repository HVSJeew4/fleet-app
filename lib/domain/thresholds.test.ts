import { describe, expect, it } from 'vitest';

import {
  DEFAULT_THRESHOLDS,
  alertLevelRank,
  parseThresholds,
  worstLevel,
} from './thresholds';

describe('parseThresholds', () => {
  it('returns the defaults when there are no settings rows', () => {
    expect(parseThresholds([])).toEqual(DEFAULT_THRESHOLDS);
    expect(parseThresholds(null)).toEqual(DEFAULT_THRESHOLDS);
    expect(parseThresholds(undefined)).toEqual(DEFAULT_THRESHOLDS);
  });

  it('reads a configured threshold (BRD FR-ALR-04)', () => {
    const result = parseThresholds([{ key: 'alert.upcoming_km', value: 1500 }]);
    expect(result.upcomingKm).toBe(1500);
  });

  it('accepts a numeric string, since jsonb round-trips as text', () => {
    expect(parseThresholds([{ key: 'alert.upcoming_days', value: '14' }]).upcomingDays).toBe(14);
    expect(parseThresholds([{ key: 'alert.upcoming_days', value: ' 14 ' }]).upcomingDays).toBe(14);
  });

  it.each([
    ['a non-numeric string', 'soon'],
    ['a partly numeric string', '12abc'],
    ['an empty string', ''],
    ['whitespace only', '   '],
    ['null', null],
    ['undefined', undefined],
    ['a boolean', true],
    ['an array', [1]],
    ['an object', { km: 1 }],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['a fraction', 12.5],
    ['zero', 0],
    ['a negative', -100],
  ])('falls back to the default for %s', (_label, value) => {
    const result = parseThresholds([{ key: 'alert.upcoming_km', value }]);
    expect(result.upcomingKm).toBe(DEFAULT_THRESHOLDS.upcomingKm);
  });

  it('a malformed row costs only its own threshold, not the rest', () => {
    const result = parseThresholds([
      { key: 'alert.upcoming_km', value: 'nonsense' },
      { key: 'alert.upcoming_days', value: 7 },
    ]);
    expect(result.upcomingKm).toBe(DEFAULT_THRESHOLDS.upcomingKm);
    expect(result.upcomingDays).toBe(7);
  });

  it('ignores rows for keys it does not know', () => {
    expect(parseThresholds([{ key: 'ui.theme', value: 'dark' }])).toEqual(
      DEFAULT_THRESHOLDS,
    );
  });

  it('does not mutate the defaults', () => {
    parseThresholds([{ key: 'alert.upcoming_km', value: 1 }]);
    expect(DEFAULT_THRESHOLDS.upcomingKm).toBe(2000);
  });
});

describe('alert level ranking', () => {
  it('ranks levels in order of urgency', () => {
    expect(alertLevelRank('ok')).toBeLessThan(alertLevelRank('upcoming'));
    expect(alertLevelRank('upcoming')).toBeLessThan(alertLevelRank('due'));
    expect(alertLevelRank('due')).toBeLessThan(alertLevelRank('overdue'));
  });

  it('ranks expired equal to overdue — the same urgency, different wording', () => {
    expect(alertLevelRank('expired')).toBe(alertLevelRank('overdue'));
  });

  it('picks the worse of two levels ("whichever comes first")', () => {
    expect(worstLevel('ok', 'due')).toBe('due');
    expect(worstLevel('overdue', 'upcoming')).toBe('overdue');
    expect(worstLevel('ok', 'ok')).toBe('ok');
  });
});
