import { describe, expect, it } from 'vitest';

import {
  formatCount,
  formatDate,
  formatDays,
  formatEur,
  formatEurPerKm,
  formatKm,
  formatL100,
  formatMonth,
  formatRange,
} from './format';

/** Change 008-dashboards-reports / T4. Spec FR-6, FR-10, AC-10. */

describe('report formatters', () => {
  it('formats euros as whole numbers', () => {
    expect(formatEur(1234.5)).toBe('€1,235');
    expect(formatEur(0)).toBe('€0');
    expect(formatEur(-50)).toBe('-€50');
  });

  it('formats cost per km, distance, consumption and days', () => {
    expect(formatEurPerKm(0.3533)).toBe('€0.353/km');
    expect(formatKm(3279384)).toBe('3,279,384 km');
    expect(formatL100(32.73)).toBe('32.7 l/100 km');
    expect(formatL100(30)).toBe('30.0 l/100 km');
    expect(formatDays(2)).toBe('2.0 d');
    expect(formatCount(1499)).toBe('1,499');
  });

  it('shows a missing figure as a dash, never 0', () => {
    for (const f of [formatEur, formatEurPerKm, formatKm, formatL100, formatDays, formatCount]) {
      expect(f(null)).toBe('—');
      expect(f(undefined)).toBe('—');
    }
  });

  it('labels months and dates', () => {
    expect(formatMonth('2026-01')).toBe('Jan 2026');
    expect(formatMonth('2026-12')).toBe('Dec 2026');
    expect(formatMonth('2026-13')).toBe('2026-13');
    expect(formatDate('2026-01-05')).toBe('5 Jan 2026');
    expect(formatRange({ from: '2026-01-01', to: '2026-12-16' })).toBe('1 Jan 2026 – 16 Dec 2026');
  });
});
